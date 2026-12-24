import './auth-test-support';
import { listenOnLoopback } from './test-server';
import { dropTestDatabase } from './test-database';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/components/auth/auth.service';
import { BookingStatus, PaymentStatus } from '../src/libs/enums/booking.enum';
import { MemberStatus, MemberType } from '../src/libs/enums/member.enum';
import { TourStatus } from '../src/libs/enums/tour.enum';

jest.setTimeout(120000);
type Statistics = Record<string, number>;
type Result = {
	data?: { getStatisticsByAdmin: Statistics } | null;
	errors?: { message: string; extensions: { code: string } }[];
};
const query = `query { getStatisticsByAdmin {
	memberCount userCount agentCount tourCount publicTourCount pendingTourCount bookingCount paidAmount refundedAmount
} }`;

describe('Admin statistics API (disposable MongoDB)', () => {
	let app: INestApplication;
	let connection: Connection;
	const database = `tl_stats_${new Types.ObjectId().toHexString()}`;
	const originalMongo = process.env.MONGO_DEV;
	const actors: Record<string, { id: Types.ObjectId; token: string }> = {};
	const assertDatabase = () => {
		if (connection.name !== database || !/^tl_stats_[a-f0-9]{24}$/.test(database))
			throw new Error('Unsafe statistics-test database');
	};
	beforeAll(async () => {
		if (process.env.NODE_ENV === 'production' || !originalMongo) throw new Error('Development Mongo URI required');
		const uri = new URL(originalMongo);
		uri.pathname = `/${database}`;
		process.env.MONGO_DEV = uri.toString();
		const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
		app = module.createNestApplication({ logger: false });
		connection = app.get<Connection>(getConnectionToken());
		assertDatabase();
		app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
		await app.init();
		await listenOnLoopback(app);
		for (const role of [MemberType.ADMIN, MemberType.USER, MemberType.AGENT]) {
			const id = new Types.ObjectId();
			const memberNick = 'disposable-stats-' + role;
			await insert('members', [{ _id: id, memberNick, memberType: role, memberStatus: 'ACTIVE' }]);
			actors[role] = { id, token: await app.get(AuthService).createToken({ _id: id, memberNick, memberType: role }) };
		}
	});
	beforeEach(async () => {
		assertDatabase();
		await connection.collection('members').deleteMany({ _id: { $nin: Object.values(actors).map(({ id }) => id) } });
		for (const name of ['tours', 'bookings']) await connection.collection(name).deleteMany({});
	});
	afterAll(async () => {
		try {
			if (connection) {
				assertDatabase();
				await dropTestDatabase(connection);
			}
		} finally {
			try {
				await app?.close();
			} finally {
				if (originalMongo === undefined) delete process.env.MONGO_DEV;
				else process.env.MONGO_DEV = originalMongo;
			}
		}
	});
	// Records are written directly, because the API cannot create every state. Only the unique fields are added.
	const insert = (name: string, records: Record<string, unknown>[]) => connection.collection(name).insertMany(records);
	const member = (memberType: MemberType, memberStatus: MemberStatus) => ({
		memberNick: new Types.ObjectId().toHexString(),
		memberType,
		memberStatus,
	});
	const tour = (tourStatus: TourStatus) => ({ tourSlug: new Types.ObjectId().toHexString(), tourStatus });
	const booking = (bookingStatus: BookingStatus, paymentStatus: PaymentStatus, totalPrice: number) => ({
		bookingCode: new Types.ObjectId().toHexString(),
		bookingStatus,
		paymentStatus,
		totalPrice,
	});
	async function call(token?: string): Promise<Result> {
		const req = request(app.getHttpServer()).post('/graphql');
		if (token) req.set('Authorization', `Bearer ${token}`);
		return (await req.send({ query })).body as Result;
	}
	async function statistics(): Promise<Statistics> {
		const response = await call(actors.ADMIN.token);
		expect(response.errors).toBeUndefined();
		return response.data!.getStatisticsByAdmin;
	}

	it('returns zeros while there are no tours and bookings', async () => {
		expect(await statistics()).toEqual({
			memberCount: 3,
			userCount: 1,
			agentCount: 1,
			tourCount: 0,
			publicTourCount: 0,
			pendingTourCount: 0,
			bookingCount: 0,
			paidAmount: 0,
			refundedAmount: 0,
		});
	});

	it('counts members of every status except deleted ones', async () => {
		const statuses = Object.values(MemberStatus);
		await insert(
			'members',
			statuses.flatMap((status) => [
				member(MemberType.USER, status),
				member(MemberType.USER, status),
				member(MemberType.AGENT, status),
				member(MemberType.ADMIN, status),
			]),
		);
		// Four of the five statuses count, and one member of each role exists already.
		expect(statuses).toHaveLength(5);
		expect(await statistics()).toMatchObject({ memberCount: 3 + 16, userCount: 1 + 8, agentCount: 1 + 4 });
	});

	it('counts tours of every status, and the public and waiting ones separately', async () => {
		const amounts = { DRAFT: 1, PENDING: 2, ACTIVE: 3, SOLD_OUT: 4, COMPLETED: 5, CANCELLED: 6 };
		expect(Object.keys(amounts).sort()).toEqual(Object.values(TourStatus).sort());
		await insert(
			'tours',
			Object.entries(amounts).flatMap(([status, count]) =>
				Array.from({ length: count }, () => tour(status as TourStatus)),
			),
		);
		expect(await statistics()).toMatchObject({ tourCount: 21, publicTourCount: 7, pendingTourCount: 2 });
	});

	it('counts all bookings, but adds up only paid and refunded prices', async () => {
		await insert('bookings', [
			booking(BookingStatus.PENDING, PaymentStatus.UNPAID, 1000),
			booking(BookingStatus.CONFIRMED, PaymentStatus.UNPAID, 2000),
			booking(BookingStatus.REJECTED, PaymentStatus.UNPAID, 3000),
			booking(BookingStatus.CANCELLED, PaymentStatus.UNPAID, 4000),
			booking(BookingStatus.CONFIRMED, PaymentStatus.PAID, 100),
			booking(BookingStatus.COMPLETED, PaymentStatus.PAID, 20),
			booking(BookingStatus.CANCELLED, PaymentStatus.REFUNDED, 7),
			booking(BookingStatus.COMPLETED, PaymentStatus.REFUNDED, 0.5),
		]);
		expect(await statistics()).toMatchObject({ bookingCount: 8, paidAmount: 120, refundedAmount: 7.5 });
	});

	it('returns amounts in whole cents', async () => {
		const prices = [0.1, 0.2, 19.99];
		await insert('bookings', [
			...prices.map((price) => booking(BookingStatus.CONFIRMED, PaymentStatus.PAID, price)),
			...prices.slice(0, 2).map((price) => booking(BookingStatus.CANCELLED, PaymentStatus.REFUNDED, price)),
		]);
		expect(await statistics()).toMatchObject({ paidAmount: 20.29, refundedAmount: 0.3 });
	});

	it('is only for admins who are still active', async () => {
		for (const role of [MemberType.USER, MemberType.AGENT]) {
			const response = await call(actors[role].token);
			expect(response.errors?.[0].extensions.code).toBe('FORBIDDEN');
			expect(response.data).toBeNull();
		}
		expect((await call()).errors?.[0].extensions.code).toBe('UNAUTHENTICATED');
		const members = connection.collection('members');
		await members.updateOne({ _id: actors.ADMIN.id }, { $set: { memberStatus: 'BLOCK' } });
		try {
			expect((await call(actors.ADMIN.token)).errors?.[0].extensions.code).toBe('FORBIDDEN');
		} finally {
			await members.updateOne({ _id: actors.ADMIN.id }, { $set: { memberStatus: 'ACTIVE' } });
		}
	});
});
