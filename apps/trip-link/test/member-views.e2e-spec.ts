import './auth-test-support';
import { listenOnLoopback } from './test-server';
import { dropTestDatabase } from './test-database';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection, Model, Types } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/components/auth/auth.service';
import { ViewService } from '../src/components/view/view.service';
import { MemberStatus, MemberType } from '../src/libs/enums/member.enum';

type Actor = { id: Types.ObjectId; token: string };
type Profile = { _id: string; memberViews: number };
type Response = {
	data?: { getMember?: Profile; getCurrentMember?: Profile } | null;
	errors?: Array<{ extensions?: { code?: string } }>;
};
jest.setTimeout(45000);

describe('Member profile views (e2e)', () => {
	let app: INestApplication;
	let connection: Connection;
	let originalMongo: string | undefined;
	let database: string;
	let user: Actor;
	let otherUser: Actor;
	let agent: Actor;
	let admin: Actor;

	beforeAll(async () => {
		if (process.env.NODE_ENV === 'production') throw new Error('Profile view tests cannot run in production');
		originalMongo = process.env.MONGO_DEV;
		if (!originalMongo) throw new Error('MONGO_DEV is required');
		database = `tl_mvw_e2e_${new Types.ObjectId().toHexString()}`;
		const url = new URL(originalMongo);
		url.pathname = `/${database}`;
		process.env.MONGO_DEV = url.toString();
		const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
		app = module.createNestApplication();
		app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
		await app.init();
		await listenOnLoopback(app);
		connection = app.get<Connection>(getConnectionToken());
		if (connection.name !== database) throw new Error('Unexpected profile view database');
		for (const name of ['Member', 'View']) await app.get<Model<unknown>>(getModelToken(name)).init();
		user = await actor(MemberType.USER);
		otherUser = await actor(MemberType.USER);
		agent = await actor(MemberType.AGENT);
		admin = await actor(MemberType.ADMIN);
	});
	afterAll(async () => {
		try {
			if (connection && connection.name === database && /^tl_mvw_e2e_[a-f0-9]{24}$/.test(database))
				await dropTestDatabase(connection);
		} finally {
			if (app) await app.close();
			if (originalMongo === undefined) delete process.env.MONGO_DEV;
			else process.env.MONGO_DEV = originalMongo;
		}
	});

	it.each([MemberType.USER, MemberType.AGENT])(
		'counts each signed-in USER and AGENT once on a %s profile and refreshes the last visit',
		async (role) => {
			const target = (await actor(role)).id;
			const before = await member(target);
			expect((await profile(target, user.token)).data?.getMember?.memberViews).toBe(1);
			const oldDate = new Date('2000-01-01');
			const key = { memberId: user.id, viewRefId: target, viewGroup: 'MEMBER' };
			await connection.collection('views').updateOne(key, { $set: { updatedAt: oldDate } });
			expect((await profile(target, user.token)).data?.getMember?.memberViews).toBe(1);
			expect((await connection.collection('views').findOne(key))?.updatedAt).not.toEqual(oldDate);
			expect((await profile(target, agent.token)).data?.getMember?.memberViews).toBe(2);
			expect(await views(target)).toBe(2);
			// Only the counter changes; updatedAt and every other field stay the same.
			expect(await member(target)).toEqual({ ...before, memberViews: 2 });
		},
	);

	it('does not count own, anonymous, ADMIN or current-member reads', async () => {
		const target = await actor(MemberType.AGENT);
		for (const [id, token] of [
			[target.id.toHexString(), target.token],
			[target.id.toHexString().toUpperCase(), target.token],
			[target.id.toHexString(), ''],
			[target.id.toHexString(), admin.token],
		]) {
			const response = await profile(id, token);
			expect(response.errors).toBeUndefined();
			expect(response.data?.getMember?.memberViews).toBe(0);
		}
		const current = await send('{ getCurrentMember { _id memberViews } }', {}, target.token);
		expect(current.data?.getCurrentMember?.memberViews).toBe(0);
		expect(await views(target.id)).toBe(0);
	});

	it('records nothing for ADMIN, unavailable, missing or invalid profiles', async () => {
		const total = await connection.collection('views').countDocuments();
		const targets = [admin.id, new Types.ObjectId()];
		for (const status of [MemberStatus.BLOCK, MemberStatus.SUSPENDED, MemberStatus.DELETE])
			targets.push((await actor(MemberType.AGENT, status)).id);
		for (const target of targets)
			expect((await profile(target, user.token)).errors?.[0].extensions?.code).toBe('NOT_FOUND');
		expect((await profile('invalid', user.token)).errors?.[0].extensions?.code).toBe('BAD_REQUEST');
		expect(await connection.collection('views').countDocuments()).toBe(total);
	});

	it('counts simultaneous first visits exactly once per viewer', async () => {
		const target = (await actor(MemberType.AGENT)).id;
		const responses = await Promise.all(
			[user, user, user, otherUser, agent].map((viewer) => profile(target, viewer.token)),
		);
		for (const response of responses) expect(response.errors).toBeUndefined();
		expect(await views(target)).toBe(3);
		expect((await member(target))?.memberViews).toBe(3);
	});

	it('saves neither the visit nor the counter when counting fails (injected database failure)', async () => {
		const target = (await actor(MemberType.AGENT)).id;
		const before = await member(target);
		const spy = jest
			.spyOn(app.get<ViewService>(ViewService), 'countTargetViews')
			.mockRejectedValueOnce(new Error('Injected private database failure'));
		try {
			const response = await profile(target, user.token);
			expect(response.errors?.[0].extensions?.code).toBe('INTERNAL_SERVER_ERROR');
			expect(JSON.stringify(response)).not.toContain('Injected private');
		} finally {
			spy.mockRestore();
		}
		expect(await views(target)).toBe(0);
		expect(await member(target)).toEqual(before);
	});

	const member = (id: Types.ObjectId) => connection.collection('members').findOne({ _id: id });
	const views = (id: Types.ObjectId) =>
		connection.collection('views').countDocuments({ viewRefId: id, viewGroup: 'MEMBER' });
	const profile = (id: Types.ObjectId | string, token: string) =>
		send(
			'query GetMember($memberId: String!) { getMember(memberId: $memberId) { _id memberViews } }',
			{ memberId: String(id) },
			token,
		);
	async function send(query: string, variables: object, token: string): Promise<Response> {
		const response = await request(app.getHttpServer())
			.post('/graphql')
			.set(token ? { Authorization: `Bearer ${token}` } : {})
			.send({ query, variables });
		return response.body as Response;
	}
	async function actor(role: MemberType, status = MemberStatus.ACTIVE): Promise<Actor> {
		const id = new Types.ObjectId();
		const nick = `mvw-${id.toHexString()}`;
		await app.get<Model<unknown>>(getModelToken('Member')).create({
			_id: id,
			memberNick: nick,
			memberType: role,
			memberStatus: status,
			memberPassword: 'disposable-test-hash',
		});
		return {
			id,
			token: await app.get<AuthService>(AuthService).createToken({ _id: id, memberNick: nick, memberType: role }),
		};
	}
});
