import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	OnModuleDestroy,
	UnauthorizedException,
} from '@nestjs/common';
import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway } from '@nestjs/websockets';
import WebSocket, { type RawData } from 'ws';
import { AuthService } from '../components/auth/auth.service';
import { SocketService } from './socket.service';
import {
	CHAT_AUTH_TIMEOUT_MS,
	CHAT_MAX_PAYLOAD_BYTES,
	CHAT_MAX_QUEUED_COMMANDS,
	CHAT_TYPING_EXPIRE_MS,
} from './socket.types';
import type { ChatClient, ChatErrorCode, ChatMember, ChatResponse, SocketSession } from './socket.types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

@Injectable()
@WebSocketGateway({ path: '/chat', maxPayload: CHAT_MAX_PAYLOAD_BYTES })
export class SocketGateway implements OnGatewayConnection<WebSocket>, OnGatewayDisconnect<WebSocket>, OnModuleDestroy {
	private roomQueue: Promise<void> = Promise.resolve();
	private stopping = false;

	constructor(
		private readonly auth: AuthService,
		private readonly chat: SocketService,
	) {}

	public handleConnection(client: WebSocket): void {
		if (this.stopping) {
			client.close(1001, 'Server shutting down');
			return;
		}
		const session = this.chat.register(client);
		session.authTimer = setTimeout(
			() => this.reject(client, 'UNAUTHENTICATED', 'Authentication timed out', 1008),
			CHAT_AUTH_TIMEOUT_MS,
		);
		// Handle raw frames explicitly: the default WsAdapter silently ignores malformed JSON and unknown events.
		client.on('message', (raw: RawData, binary: boolean) => this.receive(client, raw, binary));
	}

	public handleDisconnect(client: WebSocket): void {
		const member = this.chat.detach(client);
		if (member) this.announceLeave(member);
	}

	/** For changes by an admin: a member who may no longer chat is disconnected now, not at the next activity in the room. */
	public recheckMember(memberId: string): void {
		this.enqueue(async () => {
			await this.validRecipients(memberId);
		});
	}

	public onModuleDestroy(): void {
		this.stopping = true;
		this.chat.shutdown();
	}

	private receive(client: WebSocket, raw: RawData, binary: boolean): void {
		const session = this.chat.getSession(client);
		if (!session || this.stopping) return;
		if (session.pending >= CHAT_MAX_QUEUED_COMMANDS) {
			this.reject(client, 'TOO_MANY_REQUESTS', 'Too many queued commands', 1013);
			return;
		}
		// Retain at most 20 small frames per connection; process commands in room order.
		session.pending++;
		this.enqueue(async () => {
			try {
				if (!this.current(client, session)) return;
				if (binary) throw new BadRequestException('Binary messages are not supported');
				const bytes = Array.isArray(raw) ? Buffer.concat(raw) : Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
				if (bytes.length > CHAT_MAX_PAYLOAD_BYTES) {
					this.reject(client, 'BAD_REQUEST', 'Frame too large', 1009);
					return;
				}
				let command: unknown;
				try {
					command = JSON.parse(bytes.toString('utf8')) as unknown;
				} catch {
					throw new BadRequestException('Invalid JSON');
				}
				await this.command(client, session, command);
			} catch (error: unknown) {
				this.handleFailure(client, error);
			} finally {
				session.pending--;
			}
		});
	}

	private async command(client: WebSocket, session: SocketSession, command: unknown): Promise<void> {
		if (
			!isRecord(command) ||
			typeof command.event !== 'string' ||
			Object.keys(command).some((key) => !['event', 'data'].includes(key))
		)
			throw new BadRequestException('Invalid command');
		if (session.member && !(isRecord(command) && command.event === 'reauthenticate')) {
			if (!session.token) throw new UnauthorizedException();
			session.member = await this.verify(session.token);
			if (!this.current(client, session)) return;
		}
		if (command.event === 'authenticate' || command.event === 'reauthenticate') {
			if (session.member && command.event === 'authenticate') throw new BadRequestException('Already authenticated');
			if (
				!isRecord(command.data) ||
				typeof command.data.token !== 'string' ||
				!command.data.token.trim() ||
				Object.keys(command.data).some((key) => key !== 'token')
			)
				throw new UnauthorizedException();
			const token = command.data.token.trim();
			const member = await this.verify(token);
			if (!this.current(client, session)) return;
			if (session.member && session.member._id !== member._id) throw new UnauthorizedException();
			const joins = !session.member;
			session.token = token;
			session.member = member;
			if (session.authTimer) clearTimeout(session.authTimer);
			const recipients = await this.validRecipients();
			if (!this.current(client, session)) return;
			this.send(client, {
				event: 'authenticated',
				data: { memberData: session.member, totalClients: this.chat.totalClients() },
			});
			this.send(client, { event: 'getMessages', data: { list: this.chat.history() } });
			for (const typingMember of this.chat.presence().list)
				if (this.chat.isTyping(typingMember._id))
					this.send(client, { event: 'typing', data: { memberData: typingMember, isTyping: true } });
			// A member who only renews the access token was here before.
			if (joins)
				this.broadcast(recipients, {
					event: 'info',
					data: { action: 'joined', memberData: session.member, totalClients: this.chat.totalClients() },
				});
			this.broadcast(recipients, { event: 'presence', data: this.chat.presence() });
			return;
		}
		if (!session.member || !session.token) throw new UnauthorizedException();
		if (command.event === 'getMessages') {
			if (!isRecord(command.data) || Object.keys(command.data).length)
				throw new BadRequestException('getMessages requires empty data');
			this.send(client, { event: 'getMessages', data: { list: this.chat.history() } });
			return;
		}
		if (command.event === 'typing') {
			if (
				!isRecord(command.data) ||
				typeof command.data.isTyping !== 'boolean' ||
				Object.keys(command.data).some((key) => key !== 'isTyping')
			)
				throw new BadRequestException('typing requires isTyping boolean');
			// Ignore refresh floods before revalidating the entire room; sender validation still occurs above.
			if (!this.chat.setTyping(client, command.data.isTyping)) return;
			const deadline = session.typingUntil;
			const recipients = await this.validRecipients();
			if (!this.current(client, session)) return;
			this.broadcastTyping(recipients, session.member);
			if (command.data.isTyping) {
				session.typingTimer = setTimeout(
					() => {
						this.enqueue(async () => {
							if (
								!this.current(client, session) ||
								session.typingUntil !== deadline ||
								!this.chat.setTyping(client, false)
							)
								return;
							const valid = await this.validRecipients();
							this.broadcastTyping(valid, session.member!);
						});
					},
					Math.max(0, (deadline ?? Date.now() + CHAT_TYPING_EXPIRE_MS) - Date.now()),
				);
			}
			return;
		}
		if (command.event !== 'message') throw new BadRequestException('Unknown event');
		if (typeof command.data !== 'string' || command.data.trim().length < 1 || command.data.trim().length > 1000)
			throw new BadRequestException('Message must contain 1–1000 characters');
		const recipients = await this.validRecipients();
		if (!this.current(client, session)) return;
		const message = this.chat.addMessage(command.data.trim(), session.member);
		this.broadcast(recipients, { event: 'message', data: message });
		if (this.chat.setTyping(client, false)) this.broadcastTyping(recipients, session.member);
	}

	private async verify(token: string): Promise<ChatMember> {
		const member = await this.auth.verifyToken(token, true);
		return {
			_id: member.sub,
			memberNick: member.memberNick,
			memberType: member.memberType,
			memberImage: member.memberImage ?? '',
		};
	}

	private async validRecipients(memberId?: string): Promise<ChatClient[]> {
		const clients = this.chat
			.authenticatedClients()
			.filter(([, session]) => memberId === undefined || session.member!._id === memberId);
		// All at once, so that a message does not take longer with every member who is online.
		const verified = await Promise.all(
			clients.map(async ([client, session]) => {
				try {
					session.member = await this.verify(session.token!);
					return true;
				} catch (error: unknown) {
					this.handleFailure(client, error);
					return false; // With an expired token the connection stays open, but gets no room data.
				}
			}),
		);
		return clients.filter(([client, session], index) => verified[index] && this.current(client, session));
	}

	private broadcastTyping(recipients: ChatClient[], member: ChatMember): void {
		this.broadcast(recipients, {
			event: 'typing',
			data: { memberData: member, isTyping: this.chat.isTyping(member._id) },
		});
	}

	private current(client: WebSocket, session: SocketSession): boolean {
		return !this.stopping && client.readyState === WebSocket.OPEN && this.chat.getSession(client) === session;
	}

	private send(client: WebSocket, response: ChatResponse): void {
		if (client.readyState !== WebSocket.OPEN) return;
		try {
			client.send(JSON.stringify(response), (error?: Error) => {
				if (error) client.terminate();
			});
		} catch {
			client.terminate();
		}
	}

	private broadcast(recipients: ChatClient[], response: ChatResponse): void {
		for (const [client, session] of recipients) if (this.current(client, session)) this.send(client, response);
	}

	private reject(client: WebSocket, code: ChatErrorCode, message: string, closeCode?: number): void {
		if (!this.chat.getSession(client)) return;
		this.send(client, { event: 'error', data: { code, message } });
		if (closeCode !== undefined) {
			const member = this.chat.detach(client);
			client.close(closeCode, code);
			if (member) this.announceLeave(member);
		}
	}

	private handleFailure(client: WebSocket, error: unknown): void {
		if (error instanceof UnauthorizedException) {
			const response = error.getResponse();
			if (
				typeof response === 'object' &&
				'authCode' in response &&
				response.authCode === 'ACCESS_TOKEN_EXPIRED' &&
				!!this.chat.getSession(client)?.member
			)
				this.reject(client, 'ACCESS_TOKEN_EXPIRED', 'Access token expired');
			else this.reject(client, 'UNAUTHENTICATED', 'Please authenticate with a valid access token', 1008);
		} else if (error instanceof ForbiddenException)
			this.reject(client, 'FORBIDDEN', 'This account is not available', 1008);
		else if (error instanceof BadRequestException) this.reject(client, 'BAD_REQUEST', error.message);
		else this.reject(client, 'INTERNAL_SERVER_ERROR', 'Chat temporarily unavailable', 1011);
	}

	private announceLeave(member: ChatMember): void {
		this.enqueue(async () => {
			const recipients = await this.validRecipients();
			this.broadcast(recipients, {
				event: 'info',
				data: { action: 'left', memberData: member, totalClients: this.chat.totalClients() },
			});
			this.broadcast(recipients, { event: 'presence', data: this.chat.presence() });
			this.broadcastTyping(recipients, member);
		});
	}

	private enqueue(work: () => Promise<void>): void {
		// Room serialization also keeps message broadcasts and retained history in the same order.
		this.roomQueue = this.roomQueue
			.then(async () => {
				if (!this.stopping) await work();
			})
			.catch(() => undefined);
	}
}
