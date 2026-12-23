import './auth-test-support';
import { dropTestDatabase } from './test-database';
import { listenOnLoopback } from './test-server';
import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, mongo, Query, Types } from 'mongoose';
import request from 'supertest';
import * as bcrypt from 'bcryptjs';
import * as argon2 from 'argon2';
import type { SecurityMember } from '../src/components/auth/account-security.service';
const bcryptApi = bcrypt as unknown as { hash(value: string, rounds: number): Promise<string> };
import { AppModule } from '../src/app.module';
import { OidcProviderService } from '../src/components/auth/oidc-provider.service';
import { AccountSecurityService } from '../src/components/auth/account-security.service';
import { AuthRecordsService, digest } from '../src/components/auth/auth-records.service';
import { TokenService } from '../src/components/auth/token.service';
import { MemberType } from '../src/libs/enums/member.enum';
jest.setTimeout(60000);
type Actor = { client: ReturnType<typeof request.agent>; token: string; id: string; sid: string; nick: string };

interface SecurityResponse {
	errors?: { message: string; extensions?: { code?: string } }[];
	data: {
		signup: { accessToken: string; member: { _id: string; memberType: string } };
		login: { accessToken: string; member: { _id: string; memberType: string } };
	};
	accessToken: string;
	member: { _id: string; memberType: string; memberNick: string };
	returnTo: string;
	hasPassword: boolean;
	identities: { provider: string }[];
	authorizationUrl: string;
	codes: string[];
	recoveryCodesRemaining: number;
	emailDeliveryAvailable: boolean;
	authCode: string;
}
const wire = (response: { body: unknown }) => response.body as SecurityResponse;

const password = 'A memorable travel passphrase!';
const headers = { Origin: 'http://localhost:3000', 'X-TripLink-Auth': '1' };
const forgotReply = { message: 'If a verified recovery email is available, you will receive a reset link.' };
describe('Unified account security (real HTTP/MongoDB; mocked provider exchange and SMTP)', () => {
	let app: INestApplication,
		db: Connection,
		database: string,
		originalMongo: string | undefined,
		counter = 0;
	const assertDatabase = () => {
		if (db.name !== database || !/^tl_sec_e2e_[a-f0-9]{24}$/.test(database))
			throw new Error('Unexpected security fixture database');
	};
	beforeAll(async () => {
		originalMongo = process.env.MONGO_DEV;
		if (!originalMongo) throw new Error('MONGO_DEV is required');
		database = 'tl_sec_e2e_' + new Types.ObjectId().toHexString();
		const url = new URL(originalMongo);
		url.pathname = '/' + database;
		process.env.MONGO_DEV = url.toString();
		const providers = {
			available: () => ['GOOGLE', 'TELEGRAM', 'KAKAO'],
			frontend: 'http://localhost:3000',
			get: (value: string) => ({
				provider: value.toUpperCase(),
				clientId: 'fixture',
				authorization: 'https://accounts.google.com/o/oauth2/v2/auth',
			}),
			authorization: (_config: unknown, state: string, nonce: string) =>
				`https://accounts.google.com/o/oauth2/v2/auth?state=${state}&nonce=${nonce}`,
			exchange: jest.fn((config: { provider: string }, code: string) => ({
				provider: config.provider,
				subject: code,
				name: 'Social fixture',
				email: code === 'email-conflict' ? 'owned@example.com' : undefined,
				emailVerified: code === 'email-conflict',
			})),
		};
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideProvider(OidcProviderService)
			.useValue(providers)
			.compile();
		app = module.createNestApplication();
		app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
		db = app.get(getConnectionToken());
		assertDatabase();
		await app.init();
		await listenOnLoopback(app);
		for (const name of ['Member', 'AuthIdentity', 'AuthTransaction', 'AuthSecurity', 'AuthRateLimit', 'RefreshSession'])
			await db.model(name).init();
	});
	beforeEach(async () => {
		// Every test shares one loopback IP; limits must not depend on how many tests ran before.
		assertDatabase();
		await db.model('AuthRateLimit').deleteMany({}).exec();
	});
	afterAll(async () => {
		try {
			if (db) {
				assertDatabase();
				await dropTestDatabase(db);
			}
		} finally {
			try {
				if (app) await app.close();
			} finally {
				process.env.MONGO_DEV = originalMongo;
			}
		}
	});
	const gql = (client: ReturnType<typeof request.agent>, query: string, input?: unknown, token?: string) =>
		client
			.post('/graphql')
			.set(headers)
			.set(token ? { Authorization: 'Bearer ' + token } : {})
			.send({ query, variables: { input } });
	async function signup(nick = 'secure_' + ++counter, email?: string): Promise<Actor> {
		const client = request.agent(app.getHttpServer());
		const result = await gql(
			client,
			'mutation($input:MemberInput!){signup(input:$input){accessToken member{_id memberType}}}',
			{ memberNick: nick, memberPassword: password, ...(email ? { memberEmail: email } : {}) },
		);
		expect(wire(result).errors).toBeUndefined();
		const data = wire(result).data.signup;
		expect(data.member.memberType).toBe('USER');
		const claims = await app.get(TokenService).verifyAccess(data.accessToken);
		return { client, token: data.accessToken, id: data.member._id, sid: claims.sid, nick };
	}
	const api = (actor: Actor, path: string, body: object = {}, method = 'post') =>
		method === 'get'
			? actor.client
					.get('/auth/' + path)
					.set(headers)
					.set('Authorization', 'Bearer ' + actor.token)
			: method === 'delete'
				? actor.client
						.delete('/auth/' + path)
						.set(headers)
						.set('Authorization', 'Bearer ' + actor.token)
				: actor.client
						.post('/auth/' + path)
						.set(headers)
						.set('Authorization', 'Bearer ' + actor.token)
						.send(body);
	async function oauth(
		client: ReturnType<typeof request.agent>,
		provider: string,
		code: string,
		intent = 'LOGIN',
		token?: string,
	) {
		const start = await client
			.post(`/auth/oauth/${provider}/start`)
			.set(headers)
			.set(token ? { Authorization: 'Bearer ' + token } : {})
			.send({ intent, returnTo: '/tour/detail?id=fixture' });
		expect(start.status).toBe(201);
		const state = new URL(wire(start).authorizationUrl).searchParams.get('state');
		return client.get(`/auth/oauth/${provider}/callback`).query({ state, code });
	}
	async function social(provider = 'telegram', subject = 'subject_' + ++counter): Promise<Actor> {
		const client = request.agent(app.getHttpServer());
		const callback = await oauth(client, provider, subject);
		expect(callback.headers.location).toBe('http://localhost:3000/account/onboarding');
		const complete = await client
			.post('/auth/social/onboarding')
			.set(headers)
			.send({ memberNick: 'social_' + ++counter });
		expect(complete.status).toBe(201);
		const claims = await app.get(TokenService).verifyAccess(wire(complete).accessToken);
		return {
			client,
			token: wire(complete).accessToken,
			id: wire(complete).member._id,
			sid: claims.sid,
			nick: wire(complete).member.memberNick,
		};
	}
	const current = (actor: Actor) =>
		gql(actor.client, 'query{getCurrentMember{_id memberType}}', undefined, actor.token);
	const forgotPassword = (actor: Actor, identifier: string, ip?: string) =>
		actor.client
			.post('/auth/password/forgot')
			.set(headers)
			.set(ip ? { 'X-Forwarded-For': ip } : {})
			.send({ identifier });
	const verifyRequest = (actor: Actor, email: string, ip: string) =>
		actor.client
			.post('/auth/email/verification/request')
			.set(headers)
			.set({ Authorization: 'Bearer ' + actor.token, 'X-Forwarded-For': ip })
			.send({ email });
	const signIn = (nick: string, memberPassword: string) =>
		gql(
			request.agent(app.getHttpServer()),
			'mutation($input:LoginInput!){login(input:$input){accessToken member{_id memberType}}}',
			{ memberNick: nick, memberPassword },
		);
	const newPassword = 'A different travel passphrase!';
	const changePassword = (actor: Actor, currentPassword: string) =>
		gql(
			actor.client,
			'mutation($input:MemberUpdate!){updateMember(input:$input){accessToken}}',
			{ passwordChange: { currentPassword, newPassword } },
			actor.token,
		);
	/** Waits up to 20 s for work that the API finishes after its reply. The caller then checks the result. */
	async function until(done: () => boolean) {
		// Not Date.now(), because some tests hold the clock.
		const end = performance.now() + 20000;
		while (!done() && performance.now() < end) await new Promise<void>((resolve) => setTimeout(resolve, 20));
	}
	/** A member with a verified recovery email. Only the mail server is mocked; callers must unset `service.mail`. */
	async function recoverable(email: string) {
		const actor = await signup();
		const service = app.get<AccountSecurityService>(AccountSecurityService) as unknown as {
			mail?: { sendMail: jest.Mock<Promise<unknown>, [{ to: string; text: string }]> };
		};
		const sendMail = jest.fn<Promise<unknown>, [{ to: string; text: string }]>().mockResolvedValue({});
		service.mail = { sendMail };
		await api(actor, 'email/verification/request', { email });
		const token = sendMail.mock.calls[0][0].text.split('#verify=')[1];
		expect((await actor.client.post('/auth/email/verification/confirm').set(headers).send({ token })).status).toBe(201);
		sendMail.mockClear();
		return { actor, service, sendMail };
	}
	it('registers without email/phone, hashes with Argon2id, and keeps credentials private', async () => {
		const a = await signup();
		const row = await db.collection('members').findOne({ _id: new Types.ObjectId(a.id) });
		expect(row?.memberPassword).toMatch(/^\$argon2id\$/);
		expect(row?.memberPhone).toBeUndefined();
		expect(row?.memberEmail).toBeUndefined();
		const result = await api(a, 'security', {}, 'get');
		expect(wire(result).hasPassword).toBe(true);
		expect(JSON.stringify(wire(result))).not.toContain(row?.memberPassword);
	});
	it('enforces case-insensitive uniqueness under concurrent signup requests', async () => {
		const nick = 'case_' + ++counter;
		const query = 'mutation($input:MemberInput!){signup(input:$input){member{_id}}}';
		const results = await Promise.all([
			gql(request.agent(app.getHttpServer()), query, { memberNick: nick.toUpperCase(), memberPassword: password }),
			gql(request.agent(app.getHttpServer()), query, { memberNick: nick, memberPassword: password }),
		]);
		expect(results.filter((r) => !wire(r).errors)).toHaveLength(1);
		expect(await db.collection('members').countDocuments({ memberNick: nick })).toBe(1);
	});
	it.each(['admin', 'john doe', 'john@doe', 'ab'])('rejects unsupported/reserved signup %s', async (memberNick) => {
		const result = await gql(
			request.agent(app.getHttpServer()),
			'mutation($input:MemberInput!){signup(input:$input){member{_id}}}',
			{ memberNick, memberPassword: password },
		);
		expect(wire(result).errors).toBeDefined();
	});
	it.each(['AGENT', 'ADMIN'])('never assigns public signup role %s', async (memberType) => {
		const result = await gql(
			request.agent(app.getHttpServer()),
			'mutation($input:MemberInput!){signup(input:$input){member{_id}}}',
			{ memberNick: 'role_' + ++counter, memberPassword: password, memberType },
		);
		expect(wire(result).errors).toBeDefined();
	});
	it('authenticates a grandfathered name and bcrypt password, rehashing without replacing ID or role', async () => {
		const member = await db.model<SecurityMember>('Member').create({
			memberNick: 'Legacy Name',
			memberPassword: await bcryptApi.hash('Legacy12!', 12),
			memberType: MemberType.AGENT,
		});
		const client = request.agent(app.getHttpServer());
		const result = await gql(
			client,
			'mutation($input:LoginInput!){login(input:$input){accessToken member{_id memberType}}}',
			{ memberNick: 'legacy name', memberPassword: 'Legacy12!' },
		);
		expect(wire(result).errors).toBeUndefined();
		expect(wire(result).data.login.member).toEqual({ _id: String(member._id), memberType: 'AGENT' });
		const stored = await db.collection('members').findOne({ _id: member._id });
		expect(stored?.memberPassword).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
		expect(stored?.memberNick).toBe('Legacy Name');
	});
	it('rehashes an argon2 0.45.1 hash with m,p,t parameter order to the standard format at login', async () => {
		// argon2 0.45.1 wrote "m=65536,p=1,t=3"; the hash bytes are identical, only the parameter order differs.
		const options = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 } as const;
		const standard = await argon2.hash('Legacy12!', options);
		const legacy = standard.replace('$m=65536,t=3,p=1$', '$m=65536,p=1,t=3$');
		expect(legacy).not.toBe(standard);
		const member = await db.model<SecurityMember>('Member').create({
			memberNick: 'order_' + ++counter,
			memberPassword: legacy,
			memberType: MemberType.USER,
		});
		const query = 'mutation($input:LoginInput!){login(input:$input){member{_id}}}';
		const input = { memberNick: member.memberNick, memberPassword: 'Legacy12!' };
		const result = await gql(request.agent(app.getHttpServer()), query, input);
		expect(wire(result).errors).toBeUndefined();
		const stored = await db.collection('members').findOne({ _id: member._id });
		expect(stored?.memberPassword).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
		expect(await argon2.verify(stored!.memberPassword as string, 'Legacy12!')).toBe(true);
		const again = await gql(request.agent(app.getHttpServer()), query, input);
		expect(wire(again).errors).toBeUndefined();
		expect((await db.collection('members').findOne({ _id: member._id }))?.memberPassword).toBe(stored?.memberPassword);
	});
	it('returns generic errors for nonexistent users and incorrect passwords', async () => {
		const a = await signup();
		const query = 'mutation($input:LoginInput!){login(input:$input){member{_id}}}';
		const absent = await gql(a.client, query, { memberNick: 'nonexistent', memberPassword: password });
		const incorrect = await gql(a.client, query, { memberNick: a.nick, memberPassword: 'incorrect password' });
		expect(wire(absent).errors![0].message).toBe(wire(incorrect).errors![0].message);
	});
	it.each(['google', 'telegram', 'kakao'])('onboards %s users without password, phone or email', async (provider) => {
		const a = await social(provider);
		const row = await db.collection('members').findOne({ _id: new Types.ObjectId(a.id) });
		expect(row?.memberPassword).toBeUndefined();
		expect(row?.memberEmail).toBeUndefined();
		expect(row?.memberPhone).toBeUndefined();
		expect(row?.memberType).toBe('USER');
		expect(wire(await current(a)).errors).toBeUndefined();
	});
	it('signs a returning provider into the same member and uses a one-time browser handoff', async () => {
		const subject = 'repeat_' + ++counter,
			a = await social('google', subject),
			client = request.agent(app.getHttpServer());
		const callback = await oauth(client, 'google', subject);
		expect(callback.headers.location).toBe('http://localhost:3000/account/complete');
		expect(String(callback.headers['set-cookie'])).not.toContain('triplink_refresh=');
		const result = await client.post('/auth/social/finish').set(headers).send({});
		expect(result.status).toBe(201);
		expect(wire(result).member._id).toBe(a.id);
		expect(wire(result).returnTo).toBe('/tour/detail?id=fixture');
		expect((await client.post('/auth/social/finish').set(headers).send({})).status).toBe(401);
	});
	it('binds state to its browser, prevents replay and separates providers', async () => {
		const client = request.agent(app.getHttpServer());
		const start = await client.post('/auth/oauth/google/start').set(headers).send({ intent: 'LOGIN' });
		const state = new URL(wire(start).authorizationUrl).searchParams.get('state');
		const stolen = await request(app.getHttpServer())
			.get('/auth/oauth/google/callback')
			.query({ state, code: 'stolen' });
		expect(stolen.headers.location).toContain('provider-failed');
		const wrong = await client.get('/auth/oauth/kakao/callback').query({ state, code: 'wrong' });
		expect(wrong.headers.location).toContain('provider-failed');
		expect(
			(await client.get('/auth/oauth/google/callback').query({ state, code: 'replay' })).headers.location,
		).toContain('provider-failed');
	});
	it('handles provider cancellation and blocks unsafe OAuth initiation origins', async () => {
		const client = request.agent(app.getHttpServer());
		expect((await client.post('/auth/oauth/google/start').send({ intent: 'LOGIN' })).status).toBe(403);
		const start = await client.post('/auth/oauth/google/start').set(headers).send({ intent: 'LOGIN' });
		const state = new URL(wire(start).authorizationUrl).searchParams.get('state');
		const cancelled = await client.get('/auth/oauth/google/callback').query({ state, error: 'access_denied' });
		expect(cancelled.headers.location).toContain('authError=cancelled');
	});
	it('requires explicit linking on email conflicts without merging accounts', async () => {
		const a = await signup(undefined, 'owned@example.com');
		const client = request.agent(app.getHttpServer());
		const result = await oauth(client, 'google', 'email-conflict');
		expect(result.headers.location).toContain('link-required');
		expect(await db.collection('authIdentities').countDocuments({ memberId: new Types.ObjectId(a.id) })).toBe(0);
	});
	it('links to the initiating member only and rejects identity ownership transfers', async () => {
		const a = await signup(),
			b = await signup(),
			subject = 'linked_' + ++counter;
		const link = await oauth(a.client, 'kakao', subject, 'LINK', a.token);
		expect(link.headers.location).toContain('security=1');
		expect(wire(await api(a, 'security', {}, 'get')).identities.map((i: { provider: string }) => i.provider)).toEqual([
			'KAKAO',
		]);
		const denied = await oauth(b.client, 'kakao', subject, 'LINK', b.token);
		expect(denied.headers.location).toContain('provider-failed');
		expect(wire(await api(b, 'security', {}, 'get')).identities).toHaveLength(0);
	});
	it('preserves a linked ADMIN role on provider sign-in', async () => {
		const a = await signup();
		await db.collection('members').updateOne({ _id: new Types.ObjectId(a.id) }, { $set: { memberType: 'ADMIN' } });
		const result = await gql(a.client, 'mutation($input:LoginInput!){login(input:$input){accessToken}}', {
			memberNick: a.nick,
			memberPassword: password,
		});
		a.token = wire(result).data.login.accessToken;
		const subject = 'admin_provider_' + ++counter;
		await oauth(a.client, 'google', subject, 'LINK', a.token);
		const client = request.agent(app.getHttpServer());
		await oauth(client, 'google', subject);
		const login = await client.post('/auth/social/finish').set(headers).send({});
		expect(wire(login).member._id).toBe(a.id);
		expect(wire(login).member.memberType).toBe('ADMIN');
	});
	it('prevents unlinking the last method, then permits adding a password and unlinking', async () => {
		const a = await social();
		expect((await api(a, 'identities/telegram', {}, 'delete')).status).toBe(400);
		expect((await api(a, 'password/set', { password })).status).toBe(201);
		expect((await api(a, 'identities/telegram', {}, 'delete')).status).toBe(200);
		const status = await api(a, 'security', {}, 'get');
		expect(wire(status).hasPassword).toBe(true);
		expect(wire(status).identities).toHaveLength(0);
		expect(wire(await current(a)).errors).toBeUndefined();
	});
	it('serializes concurrent unlinking so at least one usable provider remains', async () => {
		const a = await social('telegram');
		await oauth(a.client, 'google', 'second_' + ++counter, 'LINK', a.token);
		const results = await Promise.all([
			api(a, 'identities/telegram', {}, 'delete'),
			api(a, 'identities/google', {}, 'delete'),
		]);
		expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
		expect(wire(await api(a, 'security', {}, 'get')).identities).toHaveLength(1);
	});
	it('requires recent reauthentication and rejects a wrong password without revoking the session', async () => {
		const a = await signup();
		await db
			.collection('refreshSessions')
			.updateOne(
				{ _id: new Types.ObjectId(a.sid) },
				{ $set: { lastAuthenticatedAt: new Date(Date.now() - 6 * 60000) } },
			);
		expect(wire(await api(a, 'recovery-codes/generate')).authCode).toBe('REAUTHENTICATION_REQUIRED');
		expect((await api(a, 'security/reauthenticate', { password: 'wrong' })).status).toBe(400);
		expect(wire(await current(a)).errors).toBeUndefined();
		expect((await api(a, 'security/reauthenticate', { password })).status).toBe(201);
		expect((await api(a, 'recovery-codes/generate')).status).toBe(201);
	});
	it('allows ten current-password checks per session and window, shared by the password change and the identity check', async () => {
		const limited = {
			message: 'Too many authentication requests. Please try again later.',
			extensions: { code: 'AUTH_RATE_LIMITED', authCode: 'AUTH_RATE_LIMITED' },
		};
		// Held before sign-in and 4 minutes before the next window, as in the verification email tests.
		const next = Math.ceil(Date.now() / 900000) * 900000 + 4500000;
		const clock = jest.spyOn(Date, 'now').mockReturnValue(next - 4 * 60000);
		try {
			const a = await signup();
			const b = { ...a, token: wire(await signIn(a.nick, password)).data.login.accessToken };
			for (let n = 0; n < 5; n++) {
				expect(wire(await changePassword(a, 'wrong')).errors).toEqual([
					{ message: 'Current password is incorrect!', extensions: { code: 'UNAUTHENTICATED' } },
				]);
				expect((await api(a, 'security/reauthenticate', { password: 'wrong' })).status).toBe(400);
			}
			clock.mockReturnValue(next - 1);
			expect(wire(await changePassword(a, password)).errors).toEqual([limited]);
			const refused = await api(a, 'security/reauthenticate', { password });
			expect([refused.status, refused.body]).toEqual([
				429,
				{ message: limited.message, authCode: 'AUTH_RATE_LIMITED' },
			]);

			// The session still works, and so do other profile changes and the member's other session.
			const profile = 'mutation($input:MemberUpdate!){updateMember(input:$input){accessToken}}';
			expect(wire(await gql(a.client, profile, { memberDesc: 'Hello' }, a.token)).errors).toBeUndefined();
			expect((await api(b, 'security/reauthenticate', { password })).status).toBe(201);

			clock.mockReturnValue(next);
			expect(wire(await changePassword(a, password)).errors).toBeUndefined();
			expect(wire(await current(a)).errors).toBeUndefined();
			expect(wire(await current(b)).errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
			expect(wire(await signIn(a.nick, password)).errors).toBeDefined();
			expect(wire(await signIn(a.nick, newPassword)).errors).toBeUndefined();
		} finally {
			clock.mockRestore();
		}
	});
	it('counts every current-password guess, also in parallel requests or several in one request', async () => {
		const next = Math.ceil(Date.now() / 900000) * 900000 + 4500000;
		const clock = jest.spyOn(Date, 'now').mockReturnValue(next - 4 * 60000);
		try {
			const a = await signup();
			// GraphQL stops at the first error here, so one request holds only one wrong guess.
			const field = 'updateMember(input:$input){accessToken}';
			const several = `mutation($input:MemberUpdate!){a:${field} b:${field} c:${field}}`;
			const one = await gql(a.client, several, { passwordChange: { currentPassword: 'wrong', newPassword } }, a.token);
			expect(wire(one).errors).toHaveLength(1);

			const replies = await Promise.all(Array.from({ length: 12 }, () => changePassword(a, 'wrong')));
			const codes = replies.map((reply) => wire(reply).errors?.[0].extensions?.code).sort();
			expect(codes).toEqual([
				...Array<string>(3).fill('AUTH_RATE_LIMITED'),
				...Array<string>(9).fill('UNAUTHENTICATED'),
			]);
		} finally {
			clock.mockRestore();
		}
	});
	it('stores only recovery hashes, consumes codes once and revokes all existing sessions', async () => {
		const a = await signup();
		const result = await api(a, 'recovery-codes/generate');
		expect(wire(result).codes).toHaveLength(10);
		const code = wire(result).codes[0];
		const record = await db.collection('authSecurity').findOne({ memberId: new Types.ObjectId(a.id) });
		expect(JSON.stringify(record)).not.toContain(code);
		const body = { memberNick: a.nick, recoveryCode: code, password: 'New memorable travel passphrase!' };
		const responses = await Promise.all([
			a.client.post('/auth/password/reset').set(headers).send(body),
			a.client.post('/auth/password/reset').set(headers).send(body),
		]);
		expect(responses.filter((r) => r.status === 201)).toHaveLength(1);
		expect(wire(await current(a)).errors).toBeDefined();
		expect(
			(await db.collection('authSecurity').findOne({ memberId: new Types.ObjectId(a.id) }))?.recoveryCodeHashes,
		).toHaveLength(0);
	});
	it('cancels every remaining recovery code after a reset, keeps them after a failed one and accepts a new list', async () => {
		const a = await signup();
		const other = await signup();
		const reset = (recoveryCode: string, next: string) =>
			a.client.post('/auth/password/reset').set(headers).send({ memberNick: a.nick, recoveryCode, password: next });
		const remaining = async (id: string) =>
			(
				await db
					.collection<{ recoveryCodeHashes: string[] }>('authSecurity')
					.findOne({ memberId: new Types.ObjectId(id) })
			)?.recoveryCodeHashes;
		const codes = wire(await api(a, 'recovery-codes/generate')).codes;
		expect((await api(other, 'recovery-codes/generate')).status).toBe(201);
		expect((await reset('x'.repeat(24), 'Rejected memorable passphrase!')).status).toBe(400);
		expect(await remaining(a.id)).toHaveLength(10);

		const recovered = 'Recovered memorable passphrase!';
		expect((await reset(codes[0], recovered)).status).toBe(201);
		expect(await remaining(a.id)).toHaveLength(0);
		expect(await remaining(other.id)).toHaveLength(10);
		expect((await reset(codes[1], 'Attacker memorable passphrase!')).status).toBe(400);

		const signedIn = await gql(
			a.client,
			'mutation($input:LoginInput!){login(input:$input){accessToken member{_id memberType}}}',
			{ memberNick: a.nick, memberPassword: recovered },
		);
		expect(wire(signedIn).errors).toBeUndefined();
		const owner = { ...a, token: wire(signedIn).data.login.accessToken };
		expect(wire(await api(owner, 'security', {}, 'get')).recoveryCodesRemaining).toBe(0);
		const renewed = wire(await api(owner, 'recovery-codes/generate')).codes;
		expect(renewed).toHaveLength(10);
		expect((await reset(codes[1], 'Attacker memorable passphrase!')).status).toBe(400);
		expect((await reset(renewed[0], 'Renewed memorable passphrase!')).status).toBe(201);
	});
	it('lets only one of two different recovery codes succeed at the same time', async () => {
		const a = await signup();
		const codes = wire(await api(a, 'recovery-codes/generate')).codes;
		const responses = await Promise.all(
			[codes[0], codes[1]].map((recoveryCode) =>
				a.client
					.post('/auth/password/reset')
					.set(headers)
					.send({ memberNick: a.nick, recoveryCode, password: 'Concurrent memorable passphrase!' }),
			),
		);
		expect(responses.map((r) => r.status).sort()).toEqual([201, 400]);
	});
	it('does not deliver reset mail without a verified recovery address and returns the same response', async () => {
		const a = await signup();
		const known = await a.client.post('/auth/password/forgot').set(headers).send({ identifier: a.nick });
		const unknown = await a.client.post('/auth/password/forgot').set(headers).send({ identifier: 'missing_account' });
		expect(wire(known)).toEqual(wire(unknown));
		expect(wire(await api(a, 'security', {}, 'get')).emailDeliveryAvailable).toBe(false);
	});
	it('verifies a recovery email, atomically consumes a reset token and cancels recovery codes (mock SMTP)', async () => {
		const a = await signup();
		const codes = wire(await api(a, 'recovery-codes/generate')).codes;
		expect(codes).toHaveLength(10);
		const actual: unknown = app.get<AccountSecurityService>(AccountSecurityService);
		const service = actual as { mail?: { sendMail: jest.Mock<Promise<unknown>, [{ text: string }]> } };
		const sendMail = jest.fn<Promise<unknown>, [{ text: string }]>().mockResolvedValue({});
		service.mail = { sendMail };
		try {
			expect((await api(a, 'email/verification/request', { email: 'recovery@example.com' })).status).toBe(201);
			const verify = sendMail.mock.calls[0][0].text.split('#verify=')[1];
			expect(
				(await a.client.post('/auth/email/verification/confirm').set(headers).send({ token: verify })).status,
			).toBe(201);
			expect(
				(await a.client.post('/auth/email/verification/confirm').set(headers).send({ token: verify })).status,
			).toBe(401);
			const requested = await a.client.post('/auth/password/forgot').set(headers).send({ identifier: a.nick });
			expect(requested.status).toBe(201);
			await until(() => sendMail.mock.calls.length > 1);
			expect(sendMail).toHaveBeenCalledTimes(2);
			const reset = sendMail.mock.calls[1][0].text.split('#reset=')[1];
			const input = { token: reset, password: 'Another memorable travel passphrase!' };
			expect((await a.client.post('/auth/password/reset').set(headers).send(input)).status).toBe(201);
			expect((await a.client.post('/auth/password/reset').set(headers).send(input)).status).toBe(401);
			expect(
				(await db.collection('authSecurity').findOne({ memberId: new Types.ObjectId(a.id) }))?.recoveryCodeHashes,
			).toHaveLength(0);
			const oldCode = { memberNick: a.nick, recoveryCode: codes[0], password: 'Attacker memorable passphrase!' };
			expect((await a.client.post('/auth/password/reset').set(headers).send(oldCode)).status).toBe(400);
			expect(wire(await current(a)).errors).toBeDefined();
		} finally {
			service.mail = undefined;
		}
	});
	it('reports a failed verification email clearly, without logging the address or link (mock SMTP)', async () => {
		const a = await signup();
		const service = app.get<AccountSecurityService>(AccountSecurityService) as unknown as {
			mail?: { sendMail: jest.Mock<Promise<unknown>, [{ text: string }]> };
		};
		const sendMail = jest.fn<Promise<unknown>, [{ text: string }]>().mockResolvedValue({});
		const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
		const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		const security = () => db.collection('authSecurity').findOne({ memberId: new Types.ObjectId(a.id) });
		const confirm = (token: string) => a.client.post('/auth/email/verification/confirm').set(headers).send({ token });
		service.mail = { sendMail };
		try {
			await api(a, 'email/verification/request', { email: 'first@example.com' });
			expect((await confirm(sendMail.mock.calls[0][0].text.split('#verify=')[1])).status).toBe(201);

			sendMail.mockRejectedValue(
				Object.assign(new Error('Recipient refused: 550 <second@example.com> no such user'), {
					code: 'EENVELOPE',
					responseCode: 550,
				}),
			);
			const failed = await api(a, 'email/verification/request', { email: 'second@example.com' });
			expect(failed.status).toBe(503);
			expect(wire(failed)).toEqual({
				statusCode: 503,
				error: 'Service Unavailable',
				message: 'Unable to send the verification email. Check the address and try again later.',
			});
			const unsent = sendMail.mock.calls[1][0].text.split('#verify=')[1];
			const logged = JSON.stringify([warn.mock.calls, error.mock.calls]);
			expect(warn.mock.calls).toEqual([['Verification email was not sent (EENVELOPE)']]);
			expect(logged).not.toContain('second@example.com');
			expect(logged).not.toContain(unsent);
			expect((await security())?.recoveryEmail).toBe('first@example.com');

			const forgot = await a.client.post('/auth/password/forgot').set(headers).send({ identifier: a.nick });
			expect(forgot.status).toBe(201);
			expect(wire(forgot)).toEqual({
				message: 'If a verified recovery email is available, you will receive a reset link.',
			});
			await until(() => sendMail.mock.calls.length > 2);
			expect(sendMail).toHaveBeenCalledTimes(3);

			sendMail.mockResolvedValue({});
			expect((await api(a, 'email/verification/request', { email: 'second@example.com' })).status).toBe(201);
			expect((await confirm(sendMail.mock.calls[3][0].text.split('#verify=')[1])).status).toBe(201);
			expect((await security())?.recoveryEmail).toBe('second@example.com');
		} finally {
			service.mail = undefined;
			warn.mockRestore();
			error.mockRestore();
		}
	});
	it('replies to forgot-password before looking up any account, then sends the links (mock SMTP)', async () => {
		const { actor, service, sendMail } = await recoverable('held@example.com');
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		// Response time must not depend on the account, so the reply may not wait for any of these lookups.
		const queries = Query.prototype as unknown as { exec: (this: Query<unknown, unknown>) => Promise<unknown> };
		const { exec } = queries;
		const lookups = jest.spyOn(queries, 'exec').mockImplementation(async function (this: Query<unknown, unknown>) {
			if (['Member', 'AuthSecurity'].includes(this.model.modelName)) await held;
			return exec.call(this) as Promise<unknown>;
		});
		let replies: { status: number; body: unknown }[] | undefined;
		const asked = Promise.all(
			[actor.nick, 'held@example.com', 'missing_account'].map((identifier) => forgotPassword(actor, identifier)),
		).then((all) => {
			replies = all;
		});
		try {
			await until(() => !!replies);
			expect(replies?.map((reply) => [reply.status, reply.body])).toEqual([
				[201, forgotReply],
				[201, forgotReply],
				[201, forgotReply],
			]);
			expect(sendMail).not.toHaveBeenCalled();
			release();
			await until(() => sendMail.mock.calls.length > 1);
			expect(sendMail.mock.calls.map(([mail]) => mail.to)).toEqual(['held@example.com', 'held@example.com']);
			const token = sendMail.mock.calls[0][0].text.split('#reset=')[1];
			const input = { token, password: 'Another memorable travel passphrase!' };
			expect((await actor.client.post('/auth/password/reset').set(headers).send(input)).status).toBe(201);
		} finally {
			release();
			await asked;
			lookups.mockRestore();
			service.mail = undefined;
		}
	});
	it.each([
		// The driver's error for an unreachable database has no code, so its type is logged instead.
		[
			'save',
			'MongoServerSelectionError',
			(text: string): Error => new mongo.MongoServerSelectionError(text, {} as never),
		],
		['send', 'EENVELOPE', (text: string): Error => Object.assign(new Error(text), { code: 'EENVELOPE' })],
	])(
		'keeps the forgot-password reply when it cannot %s the link, logging only the kind of error (mock SMTP)',
		async (step, kind, failure) => {
			const { actor, service, sendMail } = await recoverable(`${step}@example.com`);
			const failed = failure(`${step}@example.com of ${actor.nick} failed`);
			const save = jest.spyOn(app.get(AuthRecordsService), 'create');
			const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
			const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
			if (step === 'save') save.mockRejectedValueOnce(failed);
			else sendMail.mockRejectedValueOnce(failed);
			try {
				const reply = await forgotPassword(actor, actor.nick);
				expect([reply.status, reply.body]).toEqual([201, forgotReply]);
				await until(() => warn.mock.calls.length > 0);
				expect(warn.mock.calls).toEqual([[`Password reset email was not sent (${kind})`]]);
				expect(error).not.toHaveBeenCalled();
				expect(sendMail).toHaveBeenCalledTimes(step === 'save' ? 0 : 1);
			} finally {
				service.mail = undefined;
				save.mockRestore();
				warn.mockRestore();
				error.mockRestore();
			}
		},
	);
	it('sends an account at most three reset emails per window, whatever IP address or identifier asks (mock SMTP)', async () => {
		const { actor: other } = await recoverable('other@example.com');
		const { actor, service, sendMail } = await recoverable('limited@example.com');
		const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
		const server = app.getHttpAdapter().getInstance() as { set(name: string, value: unknown): unknown };
		// Hold the clock so that no window ends during the test. An hour ahead keeps MongoDB from expiring the counters.
		const start = Math.ceil(Date.now() / 900000) * 900000 + 3600000;
		const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
		server.set('trust proxy', 1);
		try {
			const replies = await Promise.all(
				[1, 2, 3, 4, 5, 6, 7].map((n) =>
					forgotPassword(actor, n % 2 ? actor.nick : 'limited@example.com', `203.0.113.${n}`),
				),
			);
			expect(replies.map((reply) => [reply.status, wire(reply)])).toEqual(Array(7).fill([201, forgotReply]));
			await until(() => sendMail.mock.calls.length + warn.mock.calls.length > 6);
			expect(sendMail.mock.calls.map(([mail]) => mail.to)).toEqual(Array(3).fill('limited@example.com'));
			expect(warn.mock.calls).toEqual(Array(4).fill(['Password reset email was not sent (account limit reached)']));

			await forgotPassword(other, other.nick, '203.0.113.8');
			await until(() => sendMail.mock.calls.length > 3);
			expect(sendMail.mock.calls.at(-1)?.[0].to).toBe('other@example.com');
		} finally {
			server.set('trust proxy', false);
			service.mail = undefined;
			clock.mockRestore();
			warn.mockRestore();
		}
	});
	it('sends a reset email again when the next window starts, before the first link expires (mock SMTP)', async () => {
		const { actor, service, sendMail } = await recoverable('window@example.com');
		const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
		const start = Math.ceil(Date.now() / 900000) * 900000 + 3600000;
		const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
		try {
			await Promise.all([1, 2, 3].map(() => forgotPassword(actor, actor.nick)));
			await until(() => sendMail.mock.calls.length > 2);
			expect(sendMail).toHaveBeenCalledTimes(3);

			clock.mockReturnValue(start + 899999);
			await forgotPassword(actor, actor.nick);
			await until(() => sendMail.mock.calls.length + warn.mock.calls.length > 3);
			expect(sendMail).toHaveBeenCalledTimes(3);

			clock.mockReturnValue(start + 900000);
			await forgotPassword(actor, actor.nick);
			await until(() => sendMail.mock.calls.length > 3);
			expect(sendMail).toHaveBeenCalledTimes(4);

			// Every link lives until the next email is allowed, so the limit cannot lock the owner out.
			const first = digest(sendMail.mock.calls[0][0].text.split('#reset=')[1]);
			const link = await db.collection<{ _id: string; expiresAt: Date }>('authTransactions').findOne({ _id: first });
			expect(link?.expiresAt.getTime()).toBeGreaterThanOrEqual(start + 900000);
		} finally {
			service.mail = undefined;
			clock.mockRestore();
			warn.mockRestore();
		}
	});
	it('sends at most three verification emails per member and window, whatever address or IP address is used (mock SMTP)', async () => {
		const service = app.get<AccountSecurityService>(AccountSecurityService) as unknown as {
			mail?: { sendMail: jest.Mock<Promise<unknown>, [{ to: string }]> };
		};
		const sendMail = jest.fn<Promise<unknown>, [{ to: string }]>().mockResolvedValue({});
		const server = app.getHttpAdapter().getInstance() as { set(name: string, value: unknown): unknown };
		const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
		// 11 minutes into a window, so that sign-ins are still recent (5 minutes) when the next one starts. An hour ahead
		// keeps the counters from expiring. Held before signup, so that the new sessions count from the same time.
		const next = Math.ceil(Date.now() / 900000) * 900000 + 4500000;
		const now = next - 4 * 60000;
		const clock = jest.spyOn(Date, 'now').mockReturnValue(now);
		let ip = 0;
		const send = (actor: Actor, email: string) => verifyRequest(actor, email, `203.0.113.${++ip}`);
		const links = () => db.collection('authTransactions').countDocuments({ kind: 'VERIFY' });
		server.set('trust proxy', 1);
		service.mail = { sendMail };
		try {
			const actor = await signup();
			const other = await signup();
			const signedInAt = (time: number) =>
				db
					.collection('refreshSessions')
					.updateOne({ _id: new Types.ObjectId(actor.sid) }, { $set: { lastAuthenticatedAt: new Date(time) } });
			await signedInAt(now - 6 * 60000);
			const stale = await send(actor, 'stale@example.com');
			expect([stale.status, wire(stale).authCode]).toEqual([403, 'REAUTHENTICATION_REQUIRED']);
			await signedInAt(now);

			for (const email of ['one@example.com', 'two@example.com']) expect((await send(actor, email)).status).toBe(201);
			sendMail.mockRejectedValueOnce(new Error('Mail server down'));
			expect((await send(actor, 'three@example.com')).status).toBe(503);
			// The failed email counts too.
			const stored = await links();
			const refused = await send(actor, 'four@example.com');
			expect([refused.status, refused.body]).toEqual([
				429,
				{ message: 'Too many authentication requests. Please try again later.', authCode: 'AUTH_RATE_LIMITED' },
			]);
			expect(sendMail).toHaveBeenCalledTimes(3);
			expect(await links()).toBe(stored);

			expect((await send(other, 'five@example.com')).status).toBe(201);
			expect(sendMail).toHaveBeenCalledTimes(4);

			clock.mockReturnValue(next - 1);
			expect((await send(actor, 'four@example.com')).status).toBe(429);
			clock.mockReturnValue(next);
			expect((await send(actor, 'four@example.com')).status).toBe(201);
		} finally {
			server.set('trust proxy', false);
			service.mail = undefined;
			clock.mockRestore();
			warn.mockRestore();
		}
	});
	it('sends at most six verification emails per address and window, from all members together (mock SMTP)', async () => {
		const service = app.get<AccountSecurityService>(AccountSecurityService) as unknown as {
			mail?: { sendMail: jest.Mock<Promise<unknown>, [{ to: string }]> };
		};
		const sendMail = jest.fn<Promise<unknown>, [{ to: string }]>().mockResolvedValue({});
		const server = app.getHttpAdapter().getInstance() as { set(name: string, value: unknown): unknown };
		const next = Math.ceil(Date.now() / 900000) * 900000 + 4500000;
		const clock = jest.spyOn(Date, 'now').mockReturnValue(next - 4 * 60000);
		let ip = 0;
		const send = async (actor: Actor, email: string) => (await verifyRequest(actor, email, `203.0.113.${++ip}`)).status;
		const links = () => db.collection('authTransactions').countDocuments({ kind: 'VERIFY' });
		server.set('trust proxy', 1);
		service.mail = { sendMail };
		try {
			const a = await signup();
			const b = await signup();
			const c = await signup();
			for (const email of ['Shared+one@example.com', 'shared+two@example.com', 'shared@example.com'])
				expect(await send(a, email)).toBe(201);
			expect(await send(a, 'shared@example.com')).toBe(429);
			// All three pass only if the request refused above did not use up the address's limit.
			for (let n = 0; n < 3; n++) expect(await send(b, 'shared@example.com')).toBe(201);

			const stored = await links();
			clock.mockReturnValue(next - 1);
			expect(await send(c, 'shared@example.com')).toBe(429);
			expect(sendMail).toHaveBeenCalledTimes(6);
			expect(await links()).toBe(stored);
			expect(await send(c, 'free@example.com')).toBe(201);
			clock.mockReturnValue(next);
			expect(await send(c, 'shared@example.com')).toBe(201);
			expect(sendMail.mock.calls.map(([mail]) => mail.to)).toEqual([
				'shared+one@example.com',
				'shared+two@example.com',
				...Array<string>(4).fill('shared@example.com'),
				'free@example.com',
				'shared@example.com',
			]);
		} finally {
			server.set('trust proxy', false);
			service.mail = undefined;
			clock.mockRestore();
		}
	});
	it('expires one-time recovery credentials even before MongoDB TTL cleanup', async () => {
		const a = await signup();
		const raw = await app.get(AuthRecordsService).create('RESET', { memberId: a.id, revision: 0 }, -1);
		expect((await a.client.post('/auth/password/reset').set(headers).send({ token: raw, password })).status).toBe(401);
	});
	it('rejects linking without authentication and rejects suspended accounts on security endpoints', async () => {
		expect(
			(await request(app.getHttpServer()).post('/auth/oauth/google/start').set(headers).send({ intent: 'LINK' }))
				.status,
		).toBe(400);
		const a = await signup();
		await db
			.collection('members')
			.updateOne({ _id: new Types.ObjectId(a.id) }, { $set: { memberStatus: 'SUSPENDED' } });
		expect((await api(a, 'security', {}, 'get')).status).toBe(403);
	});
});
