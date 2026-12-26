import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import { AuthService, type AuthTokenPayload } from '../components/auth/auth.service';
import { authFailure } from '../components/auth/token.service';
import { MemberType } from '../libs/enums/member.enum';
import { SocketGateway } from './socket.gateway';
import { SocketService } from './socket.service';

class FakeClient extends EventEmitter {
	readyState: number = WebSocket.OPEN;
	frames: Array<{ event: string; data: Record<string, unknown> }> = [];
	send = jest.fn((frame: string, callback?: (error?: Error) => void) => {
		this.frames.push(JSON.parse(frame) as { event: string; data: Record<string, unknown> });
		callback?.();
	});
	close = jest.fn(() => {
		this.readyState = WebSocket.CLOSED;
	});
	terminate = jest.fn(() => {
		this.readyState = WebSocket.CLOSED;
	});
}

const payload: AuthTokenPayload = {
	sid: '507f1f77bcf86cd799439011',
	type: 'access',
	sub: 'member-id',
	memberNick: 'Traveler',
	memberType: MemberType.USER,
	iat: 100,
	exp: 200,
};
const settle = async () => {
	await new Promise<void>((resolve) => setImmediate(resolve));
};

describe('SocketGateway authentication and command boundaries', () => {
	let verify: jest.Mock<Promise<AuthTokenPayload>, [string]>;
	let chat: SocketService;
	let gateway: SocketGateway;
	let clients: FakeClient[];
	beforeEach(() => {
		verify = jest.fn<Promise<AuthTokenPayload>, [string]>().mockResolvedValue(payload);
		chat = new SocketService();
		gateway = new SocketGateway({ verifyToken: verify } as unknown as AuthService, chat);
		clients = [];
	});
	afterEach(() => {
		gateway.onModuleDestroy();
		jest.useRealTimers();
	});
	function connect() {
		const client = new FakeClient();
		clients.push(client);
		gateway.handleConnection(client as unknown as WebSocket);
		return client;
	}
	function send(client: FakeClient, event: string, data: unknown) {
		client.emit('message', Buffer.from(JSON.stringify({ event, data })), false);
	}
	async function authenticate(client: FakeClient) {
		send(client, 'authenticate', { token: 'private-token' });
		await settle();
	}

	it('rejects unauthenticated commands without sharing room state', async () => {
		const client = connect();
		send(client, 'getMessages', {});
		await settle();
		expect(client.frames).toEqual([
			{ event: 'error', data: { code: 'UNAUTHENTICATED', message: 'Please authenticate with a valid access token' } },
		]);
		expect(client.close).toHaveBeenCalledWith(1008, 'UNAUTHENTICATED');
		expect(verify).not.toHaveBeenCalled();
	});

	it('serializes authentication followed immediately by messages and exposes only public sender identity', async () => {
		const client = connect();
		send(client, 'authenticate', { token: 'private-token' });
		send(client, 'message', '  hello  ');
		await settle();
		expect(chat.history()).toHaveLength(1);
		expect(chat.history()[0]).toMatchObject({
			text: 'hello',
			memberData: { _id: payload.sub, memberNick: payload.memberNick, memberType: payload.memberType, memberImage: '' },
		});
		const frames = JSON.stringify(client.frames);
		for (const forbidden of ['private-token', '"iat"', '"exp"', 'memberPassword', 'memberEmail'])
			expect(frames).not.toContain(forbidden);
		expect(client.frames.map((frame) => frame.event)).toEqual([
			'authenticated',
			'getMessages',
			'info',
			'presence',
			'message',
		]);
	});

	it('includes only the verified profile photo and public identity in chat frames', async () => {
		verify.mockResolvedValue({
			...payload,
			memberImage: 'uploads/member/current.png',
			memberEmail: 'private@example.com',
		} as AuthTokenPayload);
		const client = connect();
		await authenticate(client);
		expect(verify).toHaveBeenCalledWith('private-token', true);
		send(client, 'message', 'photo identity');
		send(client, 'typing', { isTyping: true });
		await settle();
		const expected = {
			_id: payload.sub,
			memberNick: payload.memberNick,
			memberType: payload.memberType,
			memberImage: 'uploads/member/current.png',
		};
		for (const frame of client.frames) {
			if (frame.event === 'presence') expect(frame.data.list).toEqual([expected]);
			else if (frame.data.memberData) expect(frame.data.memberData).toEqual(expected);
		}
		expect(chat.history()[0].memberData).toEqual(expected);
		expect(JSON.stringify(client.frames)).not.toContain('private@example.com');
	});

	it('reports malformed JSON, binary, unknown events and invalid text without changing history', async () => {
		const client = connect();
		await authenticate(client);
		client.emit('message', Buffer.from('{'), false);
		client.emit('message', Buffer.from('{}'), true);
		for (const [event, data] of [
			['unknown', {}],
			['message', '   '],
			['message', 'x'.repeat(1001)],
			['message', { text: 'spoof', memberId: 'other' }],
			['authenticate', { token: 'other' }],
		] as const)
			send(client, event, data);
		await settle();
		expect(client.frames.filter((frame) => frame.event === 'error')).toHaveLength(7);
		expect(chat.history()).toEqual([]);
		expect(client.close).not.toHaveBeenCalled();
	});

	it.each([new UnauthorizedException(), new ForbiddenException(), new Error('private database details')])(
		'closes failures with stable public codes',
		async (error) => {
			verify.mockRejectedValue(error);
			const client = connect();
			await authenticate(client);
			const code =
				error instanceof UnauthorizedException
					? 'UNAUTHENTICATED'
					: error instanceof ForbiddenException
						? 'FORBIDDEN'
						: 'INTERNAL_SERVER_ERROR';
			expect(client.frames[0].data.code).toBe(code);
			expect(client.close).toHaveBeenCalledWith(code === 'INTERNAL_SERVER_ERROR' ? 1011 : 1008, code);
			expect(JSON.stringify(client.frames)).not.toContain('private database details');
			expect(chat.totalClients()).toBe(0);
		},
	);

	it('does not admit a connection when verification finishes after its authentication deadline', async () => {
		jest.useFakeTimers();
		let resolve!: (member: AuthTokenPayload) => void;
		verify.mockImplementationOnce(
			() =>
				new Promise<AuthTokenPayload>((done) => {
					resolve = done;
				}),
		);
		const client = connect();
		send(client, 'authenticate', { token: 'private-token' });
		await jest.advanceTimersByTimeAsync(10000);
		resolve(payload);
		await jest.advanceTimersByTimeAsync(0);
		expect(client.frames.map((frame) => frame.event)).toEqual(['error']);
		expect(chat.totalClients()).toBe(0);
	});

	it('revalidates an authenticated client even when it repeats the authentication command', async () => {
		const client = connect();
		await authenticate(client);
		verify.mockRejectedValueOnce(new ForbiddenException());
		send(client, 'authenticate', { token: 'private-token' });
		await settle();
		expect(client.frames.at(-1)?.data.code).toBe('FORBIDDEN');
		expect(client.close).toHaveBeenCalledWith(1008, 'FORBIDDEN');
	});

	it('enforces frame and queue bounds without recording messages', async () => {
		const large = connect();
		large.emit('message', Buffer.from('x'.repeat(8193)), false);
		await settle();
		expect(large.close).toHaveBeenCalledWith(1009, 'BAD_REQUEST');
		const flooding = connect();
		for (let count = 0; count < 21; count++) send(flooding, 'getMessages', {});
		await settle();
		expect(flooding.close).toHaveBeenCalledWith(1013, 'TOO_MANY_REQUESTS');
		expect(chat.history()).toEqual([]);
	});

	it('removes a revoked recipient before delivering a broadcast', async () => {
		const recipient = connect();
		await authenticate(recipient);
		const sender = connect();
		send(sender, 'authenticate', { token: 'sender-token' });
		await settle();
		verify.mockImplementation((token) =>
			token === 'private-token' ? Promise.reject(new ForbiddenException()) : Promise.resolve(payload),
		);
		send(sender, 'message', 'safe broadcast');
		await settle();
		expect(recipient.frames.some((frame) => frame.event === 'message')).toBe(false);
		expect(recipient.close).toHaveBeenCalledWith(1008, 'FORBIDDEN');
		expect(sender.frames.some((frame) => frame.event === 'message')).toBe(true);
	});
	async function room(size: number) {
		const members = Array.from({ length: size }, connect);
		members.forEach((client, index) => send(client, 'authenticate', { token: `token-${index}` }));
		await settle();
		for (const client of members) client.frames.length = 0;
		return members;
	}
	it('checks all recipients at the same time and broadcasts only after the slowest check', async () => {
		const members = await room(3);
		const checks = new Map<string, () => void>();
		// The first check is the one of the sender.
		verify.mockResolvedValueOnce(payload).mockImplementation(
			(token) =>
				new Promise((resolve) => {
					checks.set(token, () => resolve({ ...payload, memberNick: `new-${token}` }));
				}),
		);
		send(members[0], 'message', 'at the same time');
		await settle();
		expect([...checks.keys()]).toEqual(['token-0', 'token-1', 'token-2']);
		checks.get('token-2')!();
		checks.get('token-0')!();
		await settle();
		expect(members.flatMap((client) => client.frames)).toEqual([]);
		checks.get('token-1')!();
		await settle();
		for (const client of members) expect(client.frames.map((frame) => frame.event)).toEqual(['message']);
		// Every check also brings the current name and photo of its member.
		expect(chat.authenticatedClients().map(([, session]) => session.member!.memberNick)).toEqual([
			'new-token-0',
			'new-token-1',
			'new-token-2',
		]);
	});
	it('announces a member who joins, but not one who only renews the access token', async () => {
		const [renewing, other] = await room(2);
		send(renewing, 'reauthenticate', { token: 'renewed-token' });
		await settle();
		expect(renewing.frames.map((frame) => frame.event)).toEqual(['authenticated', 'getMessages', 'presence']);
		expect(other.frames.map((frame) => frame.event)).toEqual(['presence']);
		other.frames.length = 0;
		// A new connection joins, whichever of the two commands it signs in with.
		send(connect(), 'reauthenticate', { token: 'new-connection' });
		await settle();
		expect(other.frames.map((frame) => frame.event)).toEqual(['info', 'presence']);
	});
	it('rechecks only the connections of the given member, and closes them without other activity', async () => {
		verify.mockImplementation((token) => Promise.resolve({ ...payload, sub: token.split('/')[0] }));
		const [firstTab, secondTab, other] = [connect(), connect(), connect()];
		send(firstTab, 'authenticate', { token: 'blocked/1' });
		send(secondTab, 'authenticate', { token: 'blocked/2' });
		send(other, 'authenticate', { token: 'other/1' });
		await settle();
		for (const client of clients) client.frames.length = 0;
		verify.mockClear();
		gateway.recheckMember('blocked');
		await settle();
		expect(verify.mock.calls.map(([token]) => token)).toEqual(['blocked/1', 'blocked/2']);
		expect(clients.flatMap((client) => client.frames)).toEqual([]);
		verify.mockImplementation((token) =>
			token.startsWith('blocked')
				? Promise.reject(new ForbiddenException())
				: Promise.resolve({ ...payload, sub: 'other' }),
		);
		gateway.recheckMember('blocked');
		await settle();
		for (const tab of [firstTab, secondTab]) {
			expect(tab.frames.map((frame) => frame.data.code)).toEqual(['FORBIDDEN']);
			expect(tab.close).toHaveBeenCalledWith(1008, 'FORBIDDEN');
		}
		expect(other.close).not.toHaveBeenCalled();
		expect(chat.presence()).toMatchObject({ totalMembers: 1, totalClients: 1 });
		expect(other.frames.filter((frame) => frame.event === 'info')).toHaveLength(2);
	});
	it('sends no room data to a recipient whose access token has expired, but keeps the connection', async () => {
		const [sender, expired, other] = await room(3);
		verify.mockImplementation((token) =>
			token === 'token-1' ? Promise.reject(authFailure('ACCESS_TOKEN_EXPIRED')) : Promise.resolve(payload),
		);
		send(sender, 'message', 'only with a valid token');
		await settle();
		expect(expired.frames).toEqual([
			{ event: 'error', data: { code: 'ACCESS_TOKEN_EXPIRED', message: 'Access token expired' } },
		]);
		expect(expired.close).not.toHaveBeenCalled();
		for (const client of [sender, other]) expect(client.frames.map((frame) => frame.event)).toEqual(['message']);
	});
	it('authenticates typing, rejects forged identities, throttles refreshes and expires indicators', async () => {
		jest.useFakeTimers({ doNotFake: ['setImmediate'] });
		const client = connect();
		await authenticate(client);
		send(client, 'typing', { isTyping: true, memberId: 'spoof' });
		await settle();
		expect(client.frames.at(-1)?.data.code).toBe('BAD_REQUEST');
		send(client, 'typing', { isTyping: true });
		await settle();
		expect(client.frames.at(-1)).toEqual({
			event: 'typing',
			data: {
				memberData: {
					_id: payload.sub,
					memberNick: payload.memberNick,
					memberType: payload.memberType,
					memberImage: '',
				},
				isTyping: true,
			},
		});
		const count = client.frames.filter((frame) => frame.event === 'typing').length;
		send(client, 'typing', { isTyping: true });
		await settle();
		expect(client.frames.filter((frame) => frame.event === 'typing')).toHaveLength(count);
		await jest.advanceTimersByTimeAsync(5000);
		await settle();
		expect(client.frames.at(-1)?.data.isTyping).toBe(false);
	});

	it('keeps another tab present and typing when one tab leaves', async () => {
		const first = connect();
		const second = connect();
		await authenticate(first);
		await authenticate(second);
		expect(second.frames.find((frame) => frame.event === 'presence')?.data).toEqual({
			list: [{ _id: payload.sub, memberNick: payload.memberNick, memberType: payload.memberType, memberImage: '' }],
			totalMembers: 1,
			totalClients: 2,
		});
		send(second, 'typing', { isTyping: true });
		await settle();
		first.readyState = WebSocket.CLOSED;
		gateway.handleDisconnect(first as unknown as WebSocket);
		await settle();
		expect(second.frames.filter((frame) => frame.event === 'presence').at(-1)?.data.totalClients).toBe(1);
		expect(second.frames.at(-1)?.data.isTyping).toBe(true);
	});
});
