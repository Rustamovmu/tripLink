import './auth-test-support';
import { dropTestDatabase } from './test-database';
import { listenOnLoopback } from './test-server';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { AuthService } from './../src/components/auth/auth.service';
import { BookingService } from './../src/components/booking/booking.service';
import { MemberType } from './../src/libs/enums/member.enum';

jest.setTimeout(30000);

type Response<T> = { data?: T | null; errors?: Array<{ message: string; extensions?: { code?: string } }> };
type Actor = { id: string; token: string };
type BookingResult = { _id: string; bookingStatus: string; paymentStatus: string; totalPrice: number };
type Fixture = { id: string; dateId: string; startDate: Date; endDate: Date };
type StoredTour = {
	_id: Types.ObjectId;
	tourAvailableSeats: number;
	tourBookingCount: number;
	tourStatus: string;
	tourFeatured: boolean;
	updatedAt: Date;
	__v?: number;
	tourAvailableDates: Array<{ _id: Types.ObjectId; availableSeats: number }>;
};
type StoredBooking = {
	_id: Types.ObjectId;
	tourId: Types.ObjectId;
	bookingStatus: string;
	paymentStatus: string;
	paymentReference?: string;
	paidAt?: Date;
	refundReference?: string;
	refundReason?: string;
	refundDeclineReason?: string;
	refundDeclinedAt?: Date;
	completedAt?: Date;
	cancellationReason?: string;
	cancelledAt?: Date;
};
// Narrow Mongoose's overloaded method to the signature intercepted in the eligibility-write test.
type TourEligibilityModel = {
	updateOne(
		filter: { _id: Types.ObjectId; tourStatus: { $in: string[] } },
		update: { $inc: { __v: number } },
		options: { session: ClientSession; timestamps: boolean },
	): ReturnType<Model<StoredTour>['updateOne']>;
};

describe('Booking lifecycle and availability (e2e)', () => {
	let app: INestApplication;
	let connection: Connection;
	let originalMongoDev: string | undefined;
	let testDatabase: string;
	let user: Actor;
	let otherUser: Actor;
	let agent: Actor;
	let otherAgent: Actor;
	let adminToken: string;

	beforeAll(async () => {
		if (process.env.NODE_ENV === 'production') throw new Error('Booking tests cannot run in production');
		originalMongoDev = process.env.MONGO_DEV;
		if (!originalMongoDev) throw new Error('MONGO_DEV is required for booking e2e tests');
		testDatabase = `tl_bk_e2e_${new Types.ObjectId().toHexString()}`;
		const mongoUrl = new URL(originalMongoDev);
		mongoUrl.pathname = `/${testDatabase}`;
		process.env.MONGO_DEV = mongoUrl.toString();
		const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
		app = moduleFixture.createNestApplication();
		app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
		await app.init();
		await listenOnLoopback(app);
		connection = app.get<Connection>(getConnectionToken());
		if (connection.name !== testDatabase) throw new Error('Unexpected test database');
		const suffix = new Types.ObjectId().toHexString().slice(-8);
		user = await signup(`user-${suffix}`, MemberType.USER);
		otherUser = await signup(`other-user-${suffix}`, MemberType.USER);
		agent = await signup(`agent-${suffix}`, MemberType.AGENT);
		otherAgent = await signup(`other-agent-${suffix}`, MemberType.AGENT);
		const adminId = new Types.ObjectId();
		// Real disposable admin account; no development member is promoted or modified.
		await connection.collection('members').insertOne({
			_id: adminId,
			memberType: MemberType.ADMIN,
			memberStatus: 'ACTIVE',
			memberNick: `admin-${suffix}`,
			memberPassword: await app.get(AuthService).hashPassword('TestPass123!'),
		});
		adminToken = await app.get(AuthService).createToken({
			_id: adminId,
			memberType: MemberType.ADMIN,
			memberNick: `admin-${suffix}`,
		});
	});

	afterAll(async () => {
		try {
			if (connection && connection.name === testDatabase) await dropTestDatabase(connection);
		} finally {
			if (app) await app.close();
			if (originalMongoDev) process.env.MONGO_DEV = originalMongoDev;
			else delete process.env.MONGO_DEV;
		}
	});

	it('reserves seats once on confirmation and restores them once on unpaid cancellation', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 2);
		expect(booking).toMatchObject({ bookingStatus: 'PENDING', paymentStatus: 'UNPAID', totalPrice: 160 });
		await expectSeats(tour, 2, 0, 'ACTIVE');
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).data?.confirmBooking.bookingStatus).toBe(
			'CONFIRMED',
		);
		await expectSeats(tour, 0, 1, 'SOLD_OUT');
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeDefined();
		await expectSeats(tour, 0, 1, 'SOLD_OUT');
		const cancelled = await cancel(booking._id, user.token);
		expect(cancelled.data?.cancelBooking.bookingStatus).toBe('CANCELLED');
		await expectSeats(tour, 2, 0, 'ACTIVE');
		expect((await cancel(booking._id, user.token)).errors).toBeDefined();
		await expectSeats(tour, 2, 0, 'ACTIVE');
	});

	it('cancels or rejects pending bookings without changing seats', async () => {
		const tour = await createTour(3);
		const cancelled = await createBooking(tour, 1);
		expect((await cancel(cancelled._id, user.token)).errors).toBeUndefined();
		const rejected = await createBooking(tour, 1);
		const result = await inputAction(
			'rejectBooking',
			'BookingRejectionInput',
			{
				bookingId: rejected._id,
				rejectionReason: 'Test rejection',
			},
			agent.token,
		);
		expect(result.data?.rejectBooking.bookingStatus).toBe('REJECTED');
		expect((await bookingAction('confirmBooking', rejected._id, agent.token)).errors).toBeDefined();
		await expectSeats(tour, 3, 0, 'ACTIVE');
	});

	it('simulates payment and refunds once without double-restoring seats', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 2);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('payBooking', booking._id, user.token)).data?.payBooking.paymentStatus).toBe('PAID');
		expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeDefined();
		expect((await cancel(booking._id, user.token)).errors).toBeDefined();
		await expectSeats(tour, 0, 1, 'SOLD_OUT');
		const input = { bookingId: booking._id, refundReason: 'Test simulated refund' };
		expect((await inputAction('refundBookingByAdmin', 'BookingRefundInput', input, user.token)).errors).toBeDefined();
		const refunded = await inputAction('refundBookingByAdmin', 'BookingRefundInput', input, adminToken);
		expect(refunded.errors).toBeUndefined();
		expect(refunded.data?.refundBookingByAdmin).toMatchObject({
			bookingStatus: 'CANCELLED',
			paymentStatus: 'REFUNDED',
		});
		await expectSeats(tour, 2, 0, 'ACTIVE');
		expect((await inputAction('refundBookingByAdmin', 'BookingRefundInput', input, adminToken)).errors).toBeDefined();
		await expectSeats(tour, 2, 0, 'ACTIVE');
	});

	it('commits only one payment when duplicate payment requests race', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		const before = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		const results = await Promise.all([
			bookingAction('payBooking', booking._id, user.token),
			bookingAction('payBooking', booking._id, user.token),
		]);
		expect(results.filter((result) => result.data?.payBooking)).toHaveLength(1);
		expect(results.filter((result) => result.errors?.length)).toHaveLength(1);
		const stored = await storedBooking(booking._id);
		expect(stored).toMatchObject({ bookingStatus: 'CONFIRMED', paymentStatus: 'PAID' });
		expect(stored?.paymentReference).toMatch(/^PAY-/);
		expect(stored?.paidAt).toBeInstanceOf(Date);
		const after = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		expect(after?.__v).toBe((before?.__v ?? 0) + 1);
		expect(after?.updatedAt).toEqual(before?.updatedAt);
		await expectSeats(tour, 1, 1, 'ACTIVE');
	});

	it('commits either payment or unpaid cancellation without mixing their states', async () => {
		for (let attempt = 0; attempt < 3; attempt++) {
			const tour = await createTour(1);
			const booking = await createBooking(tour, 1);
			expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			const [paid, cancelled] = await Promise.all([
				bookingAction('payBooking', booking._id, user.token),
				cancel(booking._id, user.token),
			]);
			expect([paid, cancelled].filter((result) => result.data)).toHaveLength(1);
			expect([paid, cancelled].filter((result) => result.errors?.length)).toHaveLength(1);
			const stored = await storedBooking(booking._id);
			if (paid.data?.payBooking) {
				expect(stored).toMatchObject({ bookingStatus: 'CONFIRMED', paymentStatus: 'PAID' });
				await expectSeats(tour, 0, 1, 'SOLD_OUT');
			} else {
				expect(stored).toMatchObject({ bookingStatus: 'CANCELLED', paymentStatus: 'UNPAID' });
				expect(stored?.paymentReference).toBeUndefined();
				await expectSeats(tour, 1, 0, 'ACTIVE');
			}
		}
	});

	it('restores seats only once when unpaid cancellations race', async () => {
		const tour = await createTour(1);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		const results = await Promise.all([cancel(booking._id, user.token), cancel(booking._id, user.token)]);
		expect(results.filter((result) => result.data?.cancelBooking)).toHaveLength(1);
		expect(results.filter((result) => result.errors?.length)).toHaveLength(1);
		expect(await storedBooking(booking._id)).toMatchObject({ bookingStatus: 'CANCELLED', paymentStatus: 'UNPAID' });
		await expectSeats(tour, 1, 0, 'ACTIVE');
	});

	it('restores seats and records a refund only once when refund requests race', async () => {
		const tour = await createTour(1);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
		const input = { bookingId: booking._id, refundReason: 'Concurrent simulated refund test' };
		const results = await Promise.all([
			inputAction('refundBookingByAdmin', 'BookingRefundInput', input, adminToken),
			inputAction('refundBookingByAdmin', 'BookingRefundInput', input, adminToken),
		]);
		expect(results.filter((result) => result.data?.refundBookingByAdmin)).toHaveLength(1);
		expect(results.filter((result) => result.errors?.length)).toHaveLength(1);
		const stored = await storedBooking(booking._id);
		expect(stored).toMatchObject({ bookingStatus: 'CANCELLED', paymentStatus: 'REFUNDED' });
		expect(stored?.refundReference).toMatch(/^REF-/);
		await expectSeats(tour, 1, 0, 'ACTIVE');
	});

	it('rejects payment if tour cancellation commits after the booking read but before the eligibility write', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		const tourModel = app.get<Model<StoredTour>>(getModelToken('Tour')) as unknown as TourEligibilityModel;
		const originalUpdate = tourModel.updateOne.bind(tourModel) as TourEligibilityModel['updateOne'];
		const before = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		let cancellationCommitted = false;
		// Pause only the first eligibility write; cancellation and all database writes remain real.
		const spy = jest.spyOn(tourModel, 'updateOne').mockImplementationOnce((filter, update, options) => {
			const query = originalUpdate(filter, update, options);
			const execute = query.exec.bind(query) as typeof query.exec;
			jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
				const cancelled = await updateTour({ tourId: tour.id, tourStatus: 'CANCELLED' });
				expect(cancelled.errors).toBeUndefined();
				cancellationCommitted = true;
				return execute();
			});
			return query;
		});
		try {
			const paid = await bookingAction('payBooking', booking._id, user.token);
			expect(cancellationCommitted).toBe(true);
			expect(paid.errors?.[0].extensions?.code).toBe('CONFLICT');
			expect(await storedBooking(booking._id)).toMatchObject({ bookingStatus: 'CANCELLED', paymentStatus: 'UNPAID' });
			expect((await storedBooking(booking._id))?.paymentReference).toBeUndefined();
			const after = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
			expect(after?.__v).toBe(before?.__v);
			await expectSeats(tour, 2, 0, 'CANCELLED');
		} finally {
			spy.mockRestore();
		}
	});

	it('enforces ownership and role restrictions without changing bookings or seats', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, otherAgent.token)).errors).toBeDefined();
		expect((await bookingAction('confirmBooking', booking._id, user.token)).errors).toBeDefined();
		expect((await cancel(booking._id, otherUser.token)).errors).toBeDefined();
		await expectSeats(tour, 2, 0, 'ACTIVE');
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('payBooking', booking._id, otherUser.token)).errors).toBeDefined();
		expect((await bookingAction('completeBooking', booking._id, otherAgent.token)).errors).toBeDefined();
		await expectSeats(tour, 1, 1, 'ACTIVE');
	});

	it('reports CONFLICT for an own booking in the wrong state and NOT_FOUND for foreign or missing bookings', async () => {
		const conflict = {
			message: 'This action is not available for the booking in its current state!',
			extensions: { code: 'CONFLICT' },
		};
		const notFound = { message: 'No data found!', extensions: { code: 'NOT_FOUND' } };
		const reject = (bookingId: string, token: string) =>
			inputAction('rejectBooking', 'BookingRejectionInput', { bookingId, rejectionReason: 'State check' }, token);
		const act = (action: string) => (bookingId: string, token: string) => bookingAction(action, bookingId, token);
		const agentActions = { confirm: act('confirmBooking'), reject, complete: act('completeBooking') };
		const userActions = { pay: act('payBooking'), cancel };

		const tour = await createTour(4);
		const pending = await createBooking(tour, 1);
		const paid = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', paid._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('payBooking', paid._id, user.token)).errors).toBeUndefined();
		const departed = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', departed._id, agent.token)).errors).toBeUndefined();
		await connection
			.collection<StoredBooking>('bookings')
			.updateOne({ _id: new Types.ObjectId(departed._id) }, { $set: { selectedDate: new Date(Date.now() - 1000) } });
		const ids = [pending._id, paid._id, departed._id];
		const before = await Promise.all(ids.map((id) => storedBooking(id)));

		// Own booking, wrong state.
		for (const result of [
			await agentActions.complete(pending._id, agent.token),
			await agentActions.confirm(paid._id, agent.token),
			await agentActions.reject(paid._id, agent.token),
			await userActions.pay(pending._id, user.token),
			await userActions.pay(paid._id, user.token),
			await userActions.cancel(paid._id, user.token),
			await userActions.pay(departed._id, user.token),
		])
			expect(result.errors?.[0]).toMatchObject(conflict);

		// Foreign bookings are indistinguishable from missing ones, whatever their state.
		for (const id of [pending._id, paid._id, new Types.ObjectId().toHexString()]) {
			for (const action of Object.values(agentActions))
				expect((await action(id, otherAgent.token)).errors?.[0]).toMatchObject(notFound);
			for (const action of Object.values(userActions))
				expect((await action(id, otherUser.token)).errors?.[0]).toMatchObject(notFound);
		}

		expect(await Promise.all(ids.map((id) => storedBooking(id)))).toEqual(before);
		await expectSeats(tour, 2, 2, 'ACTIVE');
	});

	it('does not oversell the final seat when confirmations race', async () => {
		const tour = await createTour(1);
		const first = await createBooking(tour, 1);
		const second = await createBooking(tour, 1);
		const results = await Promise.all([
			bookingAction('confirmBooking', first._id, agent.token),
			bookingAction('confirmBooking', second._id, agent.token),
		]);
		expect(results.filter((result) => result.data?.confirmBooking)).toHaveLength(1);
		expect(results.filter((result) => result.errors?.length)).toHaveLength(1);
		await expectSeats(tour, 0, 1, 'SOLD_OUT');
		const statuses = await connection
			.collection<StoredBooking>('bookings')
			.find({ tourId: new Types.ObjectId(tour.id) })
			.toArray();
		expect(statuses.map((booking) => booking.bookingStatus).sort()).toEqual(['CONFIRMED', 'PENDING']);
	});

	it('lets travelers find their own bookings of one tour', async () => {
		const tour = await createTour(3);
		const mine = [await createBooking(tour, 1), await createBooking(tour, 2)];
		await createBooking(await createTour(3), 1);
		const find = (search: object, token: string) =>
			graphql<{ getMyBookings: { list: Array<{ _id: string }>; metaCounter: Array<{ total: number }> } }>(
				`
					query MyBookings($input: MyBookingsInquiry!) {
						getMyBookings(input: $input) {
							list {
								_id
							}
							metaCounter {
								total
							}
						}
					}
				`,
				{ input: { page: 1, limit: 100, search } },
				token,
			);
		const ids = async (search: object, token = user.token) =>
			(await find(search, token)).data?.getMyBookings.list.map(({ _id }) => _id).sort();
		expect(await ids({ tourId: tour.id })).toEqual(mine.map(({ _id }) => _id).sort());
		expect(await ids({ tourId: tour.id, bookingStatus: 'CONFIRMED' })).toEqual([]);
		expect(await ids({ tourId: tour.id }, otherUser.token)).toEqual([]);
		expect((await find({ tourId: 'first' }, user.token)).errors?.[0].extensions?.code).toBe('BAD_REQUEST');
	});

	it('shows agents the other open bookings of the same traveler for the same departure', async () => {
		const tour = await createTour(10);
		const otherDate = new Types.ObjectId();
		const tours = connection.collection<{ tourAvailableDates: object[] }>('tours');
		await tours.updateOne(
			{ _id: new Types.ObjectId(tour.id) },
			{
				$push: {
					tourAvailableDates: {
						_id: otherDate,
						startDate: tour.startDate,
						endDate: tour.endDate,
						availableSeats: 10,
					},
				},
			},
		);
		const first = await createBooking(tour, 1);
		const second = await createBooking(tour, 2);
		const rejected = await createBooking(tour, 1);
		const otherDeparture = await createBooking({ ...tour, dateId: otherDate.toHexString() }, 1);
		const stranger = await inputAction(
			'createBooking',
			'BookingInput',
			{ tourId: tour.id, tourDateId: tour.dateId, numberOfPeople: 1 },
			otherUser.token,
		);
		const strangerId = stranger.data!.createBooking._id;
		const rejection = { bookingId: rejected._id, rejectionReason: 'No more rooms' };
		const decisions = [
			await inputAction('rejectBooking', 'BookingRejectionInput', rejection, agent.token),
			await bookingAction('confirmBooking', first._id, agent.token),
		];
		expect(decisions.map((result) => result.errors)).toEqual([undefined, undefined]);
		// Cannot happen through the API. It proves that an agent never gets the booking of another agent.
		const bookings = connection.collection<StoredBooking>('bookings');
		const stored = await bookings.findOne({ _id: new Types.ObjectId(second._id) });
		const foreign = { ...stored!, _id: new Types.ObjectId(), bookingCode: 'TL-FOREIGN', agentId: new Types.ObjectId() };
		await bookings.insertOne(foreign);

		type Row = { _id: string; otherOpenBookings: Array<{ _id: string }> | null };
		const list = async (action: string, type: string, token: string, input: object = {}) => {
			const result = await graphql<Record<string, { list: Row[] }>>(
				`
					query Bookings($input: ${type}!) {
						${action}(input: $input) {
							list {
								_id
								otherOpenBookings {
									_id
									bookingCode
									numberOfPeople
									bookingStatus
									paymentStatus
								}
							}
						}
					}
				`,
				{ input: { page: 1, limit: 100, search: { tourId: tour.id }, ...input } },
				token,
			);
			expect(result.errors).toBeUndefined();
			return result.data![action].list;
		};
		const others = async (input?: object) =>
			(await list('getAgentBookings', 'AgentBookingsInquiry', agent.token, input)).map((booking) => [
				booking._id,
				booking.otherOpenBookings?.map(({ _id }) => _id),
			]);
		// The newest booking comes first in the list, and the oldest one in the field.
		expect(await others()).toEqual([
			[strangerId, []],
			[otherDeparture._id, []],
			[rejected._id, [first._id, second._id]],
			[second._id, [first._id]],
			[first._id, [second._id]],
		]);
		// The other booking counts even when a filter or another page hides it.
		expect(await others({ search: { tourId: tour.id, bookingStatus: 'CONFIRMED' } })).toEqual([
			[first._id, [second._id]],
		]);
		expect(await others({ page: 4, limit: 1 })).toEqual([[second._id, [first._id]]]);
		const [, , , row] = await list('getAgentBookings', 'AgentBookingsInquiry', agent.token);
		expect(row.otherOpenBookings).toEqual([
			{
				_id: first._id,
				bookingCode: expect.stringMatching(/^TL-/) as string,
				numberOfPeople: 1,
				bookingStatus: 'CONFIRMED',
				paymentStatus: 'UNPAID',
			},
		]);
		for (const [action, type, token] of [
			['getMyBookings', 'MyBookingsInquiry', user.token],
			['getAllBookingsByAdmin', 'AllBookingsInquiry', adminToken],
		]) {
			const rows = await list(action, type, token);
			expect(rows.length).toBeGreaterThanOrEqual(4);
			expect(rows.every((booking) => booking.otherOpenBookings === null)).toBe(true);
		}
	});

	it('names missing seats and departed dates when a booking cannot be created or confirmed', async () => {
		const seatsError = {
			message: 'This departure does not have enough seats left or can no longer be booked.',
			extensions: { code: 'BAD_REQUEST' },
		};
		const book = (tour: Fixture, people: number) =>
			inputAction(
				'createBooking',
				'BookingInput',
				{ tourId: tour.id, tourDateId: tour.dateId, numberOfPeople: people },
				user.token,
			);
		// Two pending requests for two people each, but only three seats.
		const tour = await createTour(3);
		const first = await createBooking(tour, 2);
		const second = await createBooking(tour, 2);
		expect((await bookingAction('confirmBooking', first._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('confirmBooking', second._id, agent.token)).errors).toEqual([seatsError]);
		expect((await storedBooking(second._id))?.bookingStatus).toBe('PENDING');
		expect((await book(tour, 2)).errors).toEqual([seatsError]);
		await expectSeats(tour, 1, 1, 'ACTIVE');

		// The other departure of the tour has seats, the selected one has too few.
		const split = await createTour(10);
		const { startDate, endDate } = split;
		await connection.collection('tours').updateOne(
			{ _id: new Types.ObjectId(split.id) },
			{
				$set: {
					tourAvailableDates: [
						{ _id: new Types.ObjectId(split.dateId), startDate, endDate, availableSeats: 1 },
						{ _id: new Types.ObjectId(), startDate, endDate, availableSeats: 9 },
					],
				},
			},
		);
		expect((await book(split, 2)).errors).toEqual([seatsError]);

		// Seats are left, but the group is larger than the tour allows.
		const large = await createTour(10);
		expect((await book(large, 6)).errors).toEqual([
			{ message: 'Not Allowed Request!', extensions: { code: 'BAD_REQUEST' } },
		]);

		const pending = await createBooking(large, 1);
		await connection
			.collection('tours')
			.updateOne(
				{ _id: new Types.ObjectId(large.id) },
				{ $set: { 'tourAvailableDates.0.startDate': new Date(Date.now() - 60000) } },
			);
		expect((await book(large, 1)).errors).toEqual([seatsError]);
		expect((await bookingAction('confirmBooking', pending._id, agent.token)).errors).toEqual([seatsError]);
		await expectSeats(large, 10, 0, 'ACTIVE');
	});

	it('rejects date, seat and text edits on published tours', async () => {
		for (const status of ['ACTIVE', 'SOLD_OUT']) {
			const tour = await createTour(status === 'ACTIVE' ? 2 : 0, status);
			for (const change of [
				{ tourDescription: 'Updated public description' },
				{ tourAvailableSeats: 2 },
				{
					tourAvailableDates: [
						{ startDate: tour.startDate.toISOString(), endDate: tour.endDate.toISOString(), availableSeats: 2 },
					],
				},
			]) {
				const result = await updateTour({ tourId: tour.id, ...change });
				expect(result.errors?.[0].extensions?.code).toBe('FORBIDDEN');
			}
			await expectSeats(tour, status === 'ACTIVE' ? 2 : 0, 0, status);
			const stored = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
			expect(stored?.tourAvailableDates[0]._id.toHexString()).toBe(tour.dateId);
		}
	});

	it('resubmits an active tour, hides it publicly, and requires admin approval to publish again', async () => {
		const tour = await createTour(2);
		const pendingBooking = await createBooking(tour, 1);
		await connection
			.collection('tours')
			.updateOne({ _id: new Types.ObjectId(tour.id) }, { $set: { tourFeatured: true } });
		const resubmitted = await updateTour({ tourId: tour.id, tourStatus: 'PENDING', tourTitle: 'Resubmitted tour' });
		expect(resubmitted.errors).toBeUndefined();
		await expectSeats(tour, 2, 0, 'PENDING');
		const stored = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		expect(stored?.tourFeatured).toBe(false);
		expect(stored?.tourAvailableDates[0]._id.toHexString()).toBe(tour.dateId);
		const detail = await graphql('query Detail($tourId: String!) { getTour(tourId: $tourId) { _id } }', {
			tourId: tour.id,
		});
		expect(detail.errors).toBeDefined();
		const list = await graphql<{ getTours: { list: Array<{ _id: string }> } }>(
			'query Tours($input: ToursInquiry!) { getTours(input: $input) { list { _id } } }',
			{ input: { page: 1, limit: 100, search: {} } },
		);
		expect(list.errors).toBeUndefined();
		expect(list.data?.getTours.list.some((item) => item._id === tour.id)).toBe(false);
		expect((await bookingAction('confirmBooking', pendingBooking._id, agent.token)).errors).toBeDefined();
		expect((await updateTour({ tourId: tour.id, tourStatus: 'ACTIVE' })).errors?.[0].extensions?.code).toBe(
			'FORBIDDEN',
		);
		const published = await graphql(
			'mutation Approve($input: TourAdminUpdate!) { updateTourByAdmin(input: $input) { _id tourStatus } }',
			{ input: { tourId: tour.id, tourStatus: 'ACTIVE' } },
			adminToken,
		);
		expect(published.errors).toBeUndefined();
		expect((await bookingAction('confirmBooking', pendingBooking._id, agent.token)).errors).toBeUndefined();
		await expectSeats(tour, 1, 1, 'ACTIVE');
	});

	it('rejects re-approval requests by other agents and preserves existing status restrictions', async () => {
		const tour = await createTour(2);
		expect((await updateTour({ tourId: tour.id, tourStatus: 'PENDING' }, otherAgent.token)).errors).toBeDefined();
		expect(
			(await updateTour({ tourId: tour.id, tourStatus: 'PENDING' }, user.token)).errors?.[0].extensions?.code,
		).toBe('FORBIDDEN');
		await expectSeats(tour, 2, 0, 'ACTIVE');
		for (const status of ['SOLD_OUT', 'COMPLETED', 'CANCELLED']) {
			const restricted = await createTour(status === 'SOLD_OUT' ? 0 : 2, status);
			expect((await updateTour({ tourId: restricted.id, tourStatus: 'PENDING' })).errors?.[0].extensions?.code).toBe(
				'FORBIDDEN',
			);
			await expectSeats(restricted, status === 'SOLD_OUT' ? 0 : 2, 0, status);
		}
	});

	it('blocks re-approval for unpaid and paid confirmed bookings without stranding cancellation or refund', async () => {
		for (const paid of [false, true]) {
			const tour = await createTour(2);
			const booking = await createBooking(tour, 1);
			expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			if (paid) expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
			const blocked = await updateTour({ tourId: tour.id, tourStatus: 'PENDING' });
			expect(blocked.errors?.[0].extensions?.code).toBe('CONFLICT');
			expect(blocked.errors?.[0].message).toBe('Cannot resubmit a tour with confirmed bookings.');
			await expectSeats(tour, 1, 1, 'ACTIVE');
			const cancelled = paid
				? await inputAction(
						'refundBookingByAdmin',
						'BookingRefundInput',
						{ bookingId: booking._id, refundReason: 'Test refund before re-approval' },
						adminToken,
					)
				: await cancel(booking._id, user.token);
			expect(cancelled.errors).toBeUndefined();
			expect((await updateTour({ tourId: tour.id, tourStatus: 'PENDING' })).errors).toBeUndefined();
			await expectSeats(tour, 2, 0, 'PENDING');
		}
	});

	it('does not commit re-approval and booking confirmation together when they race', async () => {
		for (let attempt = 0; attempt < 3; attempt++) {
			const tour = await createTour(2);
			const booking = await createBooking(tour, 1);
			const [resubmitted, confirmed] = await Promise.all([
				updateTour({ tourId: tour.id, tourStatus: 'PENDING' }),
				bookingAction('confirmBooking', booking._id, agent.token),
			]);
			expect([resubmitted, confirmed].filter((result) => result.errors?.length)).toHaveLength(1);
			expect([resubmitted, confirmed].filter((result) => result.data)).toHaveLength(1);
			const stored = await connection
				.collection<StoredBooking>('bookings')
				.findOne({ _id: new Types.ObjectId(booking._id) });
			if (resubmitted.data?.updateTour) {
				await expectSeats(tour, 2, 0, 'PENDING');
				expect(stored?.bookingStatus).toBe('PENDING');
			} else {
				await expectSeats(tour, 1, 1, 'ACTIVE');
				expect(stored?.bookingStatus).toBe('CONFIRMED');
			}
		}
	});

	describe('open bookings after a resubmitted tour was edited', () => {
		type Departure = { startDate: string; endDate: string; availableSeats: number };
		const day = 86400000;
		const move = (date: string, days: number) => new Date(Date.parse(date) + days * day).toISOString();
		const refusal = (message: string) => [{ message, extensions: { code: 'BAD_REQUEST' } }];
		const gone = refusal('The booked departure was moved or removed, so this booking can only be rejected.');
		const unavailable = refusal('This departure does not have enough seats left or can no longer be booked.');

		// Books a departure, resubmits the tour, saves other departures and publishes the tour again.
		async function bookAndEdit(change: (booked: Departure) => Departure[]) {
			const tour = await createTour(2);
			const booking = await createBooking(tour, 1);
			expect((await updateTour({ tourId: tour.id, tourStatus: 'PENDING' })).errors).toBeUndefined();
			const tourAvailableDates = change({
				startDate: tour.startDate.toISOString(),
				endDate: tour.endDate.toISOString(),
				availableSeats: 2,
			});
			const edited = await updateTour({
				tourId: tour.id,
				tourTitle: 'A corrected title',
				tourAvailableDates,
				tourAvailableSeats: tourAvailableDates.reduce((total, date) => total + date.availableSeats, 0),
			});
			expect(edited.errors).toBeUndefined();
			expect((await adminUpdate({ tourId: tour.id, tourStatus: 'ACTIVE' })).errors).toBeUndefined();
			const departures = async () =>
				(await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) }))!
					.tourAvailableDates;
			const ids = (await departures()).map((date) => date._id.toHexString());
			expect(new Set(ids).size).toBe(ids.length);
			return { tour, booking, ids, seats: async () => (await departures()).map((date) => date.availableSeats) };
		}

		it.each<[string, (booked: Departure) => Departure[], number, number[]]>([
			['the same dates', (booked) => [booked], 0, [1]],
			['another number of seats', (booked) => [{ ...booked, availableSeats: 5 }], 0, [4]],
			[
				'an earlier departure in front',
				(booked) => [
					{ startDate: move(booked.startDate, -2), endDate: move(booked.endDate, -2), availableSeats: 3 },
					booked,
				],
				1,
				[3, 1],
			],
			['two departures with the same dates', (booked) => [booked, booked], 0, [1, 2]],
		])('can be confirmed, cancelled and booked again with %s (regression)', async (_name, change, index, seats) => {
			const { tour, booking, ids, seats: stored } = await bookAndEdit(change);
			expect(ids.indexOf(tour.dateId)).toBe(index);
			await createBooking(tour, 1);
			expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			expect(await stored()).toEqual(seats);
			expect((await cancel(booking._id, user.token)).errors).toBeUndefined();
			expect(await stored()).toEqual(seats.map((count, i) => (i === index ? count + 1 : count)));
		});

		it.each<[string, (booked: Departure) => Departure[]]>([
			['the start has moved', (booked) => [{ ...booked, startDate: move(booked.startDate, -1) }]],
			['the end has moved', (booked) => [{ ...booked, endDate: move(booked.endDate, 1) }]],
			[
				'the departure was replaced',
				(booked) => [{ ...booked, startDate: move(booked.startDate, 7), endDate: move(booked.endDate, 7) }],
			],
		])('can only be rejected or cancelled when %s', async (_name, change) => {
			const { tour, booking, ids, seats } = await bookAndEdit(change);
			const other = await createBooking({ ...tour, dateId: ids[0] }, 1);
			expect(ids).not.toContain(tour.dateId);
			expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toEqual(gone);
			expect(await seats()).toEqual([2]);
			expect((await storedBooking(booking._id))?.bookingStatus).toBe('PENDING');
			// A booking of the new departure is not affected.
			expect((await bookingAction('confirmBooking', other._id, agent.token)).errors).toBeUndefined();
			expect((await cancel(booking._id, user.token)).errors).toBeUndefined();
		});

		it('names the missing departure whatever the tour status is, and only to the agent of the booking', async () => {
			const { tour, booking } = await bookAndEdit((booked) => [{ ...booked, endDate: move(booked.endDate, 1) }]);
			const confirm = (token: string) => bookingAction('confirmBooking', booking._id, token);
			for (const status of ['DRAFT', 'PENDING', 'SOLD_OUT', 'COMPLETED', 'CANCELLED', 'ACTIVE']) {
				await setTourStatus(tour, status);
				expect((await confirm(agent.token)).errors).toEqual(gone);
			}
			expect((await confirm(otherAgent.token)).errors).toEqual([
				{ message: 'No data found!', extensions: { code: 'NOT_FOUND' } },
			]);
			expect((await confirm(user.token)).errors?.[0].extensions?.code).toBe('FORBIDDEN');
			const rejected = await inputAction(
				'rejectBooking',
				'BookingRejectionInput',
				{ bookingId: booking._id, rejectionReason: 'The departure has moved' },
				agent.token,
			);
			expect(rejected.errors).toBeUndefined();
			expect((await confirm(agent.token)).errors?.[0].extensions?.code).toBe('CONFLICT');
		});

		it('tells a traveler with an old page that the departure was moved or removed', async () => {
			const { tour, ids } = await bookAndEdit((booked) => [{ ...booked, startDate: move(booked.startDate, -1) }]);
			const missing = (message: string) => [{ message, extensions: { code: 'NOT_FOUND' } }];
			const moved = missing('This departure was moved or removed. Check the current dates.');
			const hidden = missing('No data found!');
			const book = (tourDateId: string, tourId = tour.id) =>
				inputAction('createBooking', 'BookingInput', { tourId, tourDateId, numberOfPeople: 1 }, user.token);
			const count = () => connection.collection('bookings').countDocuments({ tourId: new Types.ObjectId(tour.id) });
			expect((await book(tour.dateId)).errors).toEqual(moved);
			expect(await count()).toBe(1);
			expect((await book(ids[0])).errors).toBeUndefined();
			expect(await count()).toBe(2);
			// A tour that is not active says nothing about its departures.
			for (const status of ['DRAFT', 'PENDING', 'SOLD_OUT', 'COMPLETED', 'CANCELLED']) {
				await setTourStatus(tour, status);
				expect((await book(tour.dateId)).errors).toEqual(hidden);
				expect((await book(ids[0])).errors).toEqual(hidden);
			}
			expect((await book(ids[0], new Types.ObjectId().toHexString())).errors).toEqual(hidden);
			expect(await count()).toBe(2);
		});

		it.each([
			['still exists', true],
			['was moved', false],
		])('sends the traveler what is needed to see that the booked departure %s', async (_name, exists) => {
			const { tour, booking } = await bookAndEdit((booked) => [
				exists ? booked : { ...booked, startDate: move(booked.startDate, -1) },
			]);
			type Row = { _id: string; tourDateId: string; tourData: { tourAvailableDates: Array<{ _id: string }> } };
			for (const status of ['ACTIVE', 'PENDING', 'DRAFT', 'CANCELLED']) {
				const change = status === 'PENDING' ? updateTour : adminUpdate;
				if (status !== 'ACTIVE') expect((await change({ tourId: tour.id, tourStatus: status })).errors).toBeUndefined();
				const result = await graphql<{ getMyBookings: { list: Row[] } }>(
					`
						query MyBookings($input: MyBookingsInquiry!) {
							getMyBookings(input: $input) {
								list {
									_id
									tourDateId
									tourData {
										tourAvailableDates {
											_id
										}
									}
								}
							}
						}
					`,
					{ input: { page: 1, limit: 100, search: {} } },
					user.token,
				);
				expect(result.errors).toBeUndefined();
				const row = result.data!.getMyBookings.list.find((one) => one._id === booking._id)!;
				expect(row.tourDateId).toBe(tour.dateId);
				expect(row.tourData.tourAvailableDates).toHaveLength(1);
				expect(row.tourData.tourAvailableDates[0]._id === row.tourDateId).toBe(exists);
			}
		});

		it('keeps the seats text while the booked departure still exists', async () => {
			const tour = await createTour(2);
			const booking = await createBooking(tour, 1);
			for (const status of ['DRAFT', 'PENDING', 'SOLD_OUT', 'COMPLETED', 'CANCELLED']) {
				await setTourStatus(tour, status);
				expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toEqual(unavailable);
			}
			await setTourStatus(tour, 'ACTIVE');
			expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		});
	});

	describe('tour content that no admin has approved', () => {
		type TourData = Record<string, unknown> & { tourTitle: string; tourAvailableDates: Array<{ _id: string }> };
		type Rows = Record<string, { list: Array<{ _id: string; tourData: TourData | null }> }>;
		const content = `tourTitle tourSlug tourDescription tourDestination tourCountry tourCity tourImages tourPrice
			tourDiscountPrice tourDurationDays tourAvailableDates { _id startDate endDate availableSeats } tourAvailableSeats
			tourMaxGroupSize tourCategory tourDifficulty tourLanguages tourTransportation tourAccommodation tourMeals
			tourItinerary { day title description } tourIncludedServices tourExcludedServices`;
		const later = (tour: Fixture) => ({
			startDate: new Date(+tour.startDate + 86400000).toISOString(),
			endDate: new Date(+tour.endDate + 86400000).toISOString(),
			availableSeats: 4,
		});
		// Every field that an agent can edit gets another value.
		const newTexts = {
			tourTitle: 'A title nobody approved',
			tourDescription: 'A description that nobody approved',
			tourDestination: 'Jeju',
			tourCountry: 'Korea',
			tourCity: 'Jeju City',
			tourImages: ['new.jpg'],
			tourPrice: 900,
			tourDiscountPrice: 700,
			tourDurationDays: 2,
			tourMaxGroupSize: 4,
			tourCategory: 'NATURE',
			tourDifficulty: 'CHALLENGING',
			tourLanguages: ['Korean'],
			tourTransportation: ['Ship'],
			tourAccommodation: 'A tent',
			tourMeals: ['Lunch'],
			tourItinerary: [{ day: 2, title: 'Climb', description: 'Climb the mountain' }],
			tourIncludedServices: ['Guide'],
			tourExcludedServices: ['Insurance'],
		};

		async function tourIn(list: string, id: string, token: string): Promise<TourData | null> {
			const type = `${list.replace(/^get|ByAdmin$/g, '')}Inquiry`;
			const result = await graphql<Rows>(
				`query List($input: ${type}!) { ${list}(input: $input) { list { _id tourData { _id tourStatus ${content} } } } }`,
				{ input: { page: 1, limit: 100, search: {} } },
				token,
			);
			expect(result.errors).toBeUndefined();
			return result.data![list].list.find((row) => row._id === id)!.tourData;
		}

		// A traveler with an open booking and a review of the same tour. Both lists must always show the same tour.
		async function bookedAndReviewed() {
			const tour = await createTour(3);
			const past = await createBooking(tour, 1);
			await connection
				.collection('bookings')
				.updateOne(
					{ _id: new Types.ObjectId(past._id) },
					{ $set: { bookingStatus: 'COMPLETED', paymentStatus: 'PAID' } },
				);
			const review = await graphql<{ createReview: { _id: string } }>(
				'mutation Review($input: ReviewInput!) { createReview(input: $input) { _id } }',
				{ input: { bookingId: past._id, reviewRating: 5, reviewComment: 'A disposable review' } },
				user.token,
			);
			expect(review.errors).toBeUndefined();
			const reviewId = review.data!.createReview._id;
			const booking = await createBooking(tour, 1);
			return {
				tour,
				traveler: async () => {
					const booked = await tourIn('getMyBookings', booking._id, user.token);
					expect(await tourIn('getMyReviews', reviewId, user.token)).toEqual(booked);
					return booked;
				},
				others: () =>
					Promise.all([
						tourIn('getAgentBookings', booking._id, agent.token),
						tourIn('getAllBookingsByAdmin', booking._id, adminToken),
						tourIn('getAgentReviews', reviewId, agent.token),
						tourIn('getAllReviewsByAdmin', reviewId, adminToken),
					]),
			};
		}

		it('stays hidden from travelers in every field until an admin approves it', async () => {
			const { tour, traveler, others } = await bookedAndReviewed();
			const approved = (await traveler())!;
			expect(approved).toMatchObject({ tourTitle: 'Booking test tour', tourAccommodation: null });
			// The booked departure no longer exists, and the new one is not approved yet.
			const hidden = { ...approved, tourAvailableDates: [] };
			const departures = { tourAvailableDates: [later(tour)], tourAvailableSeats: 4 };

			expect((await updateTour({ tourId: tour.id, tourStatus: 'PENDING', ...newTexts })).errors).toBeUndefined();
			expect((await updateTour({ tourId: tour.id, ...departures })).errors).toBeUndefined();
			expect(await traveler()).toEqual({ ...hidden, tourStatus: 'PENDING' });
			for (const current of await others()) {
				expect(current).toMatchObject({ ...newTexts, ...departures, tourStatus: 'PENDING' });
			}

			// The admin returns it, the agent edits again, and the approved content is still shown.
			expect((await adminUpdate({ tourId: tour.id, tourStatus: 'DRAFT' })).errors).toBeUndefined();
			expect((await updateTour({ tourId: tour.id, tourTitle: 'A second attempt' })).errors).toBeUndefined();
			expect(await traveler()).toEqual({ ...hidden, tourStatus: 'DRAFT' });
			expect((await updateTour({ tourId: tour.id, tourStatus: 'PENDING' })).errors).toBeUndefined();
			expect(await traveler()).toEqual({ ...hidden, tourStatus: 'PENDING' });

			expect((await adminUpdate({ tourId: tour.id, tourStatus: 'ACTIVE' })).errors).toBeUndefined();
			const published = (await traveler())!;
			expect(published).toMatchObject({ ...newTexts, ...departures, tourTitle: 'A second attempt' });
			expect(published.tourStatus).toBe('ACTIVE');
			for (const current of await others()) expect(current).toEqual(published);
			const stored = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
			expect(stored).not.toHaveProperty('approvedVersion');

			// The next resubmission keeps the content that was approved last.
			const again = await updateTour({ tourId: tour.id, tourStatus: 'PENDING', tourTitle: 'A third attempt' });
			expect(again.errors).toBeUndefined();
			expect(await traveler()).toEqual({ ...published, tourStatus: 'PENDING' });
		});

		it('stays hidden when the tour is cancelled before the approval', async () => {
			for (const act of [updateTour, adminUpdate]) {
				const { tour, traveler, others } = await bookedAndReviewed();
				const approved = await traveler();
				const edited = await updateTour({ tourId: tour.id, tourStatus: 'PENDING', tourTitle: 'Never approved' });
				expect(edited.errors).toBeUndefined();
				expect((await act({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
				expect(await traveler()).toEqual({ ...approved, tourStatus: 'CANCELLED' });
				for (const current of await others()) expect(current!.tourTitle).toBe('Never approved');
			}
		});

		it('keeps the booked departure for the traveler while it still exists', async () => {
			const { tour, traveler } = await bookedAndReviewed();
			const approved = (await traveler())!;
			expect(approved.tourAvailableDates.map((date) => date._id)).toEqual([tour.dateId]);
			const booked = {
				startDate: tour.startDate.toISOString(),
				endDate: tour.endDate.toISOString(),
				availableSeats: 9,
			};
			expect((await updateTour({ tourId: tour.id, tourStatus: 'PENDING' })).errors).toBeUndefined();
			const edited = await updateTour({
				tourId: tour.id,
				tourAvailableDates: [later(tour), booked],
				tourAvailableSeats: 13,
			});
			expect(edited.errors).toBeUndefined();
			expect(await traveler()).toEqual({ ...approved, tourStatus: 'PENDING' });
		});

		it('hides a waiting tour without a stored approved version from the traveler only', async () => {
			const { tour, traveler, others } = await bookedAndReviewed();
			for (const tourStatus of ['DRAFT', 'PENDING']) {
				await connection.collection('tours').updateOne({ _id: new Types.ObjectId(tour.id) }, { $set: { tourStatus } });
				expect(await traveler()).toBeNull();
				for (const current of await others()) expect(current!.tourStatus).toBe(tourStatus);
			}
		});
	});

	describe('open bookings of a cancelled tour', () => {
		const reason = 'The tour was cancelled.';
		const tours = () => connection.collection<StoredTour>('tours');
		const statusOf = async (booking: BookingResult) => {
			const stored = await storedBooking(booking._id);
			return `${stored?.bookingStatus} ${stored?.paymentStatus}`;
		};
		const setBooking = (booking: BookingResult, values: Record<string, unknown>) =>
			connection.collection('bookings').updateOne({ _id: new Types.ObjectId(booking._id) }, { $set: values });
		const openBookings = (tour: Fixture) =>
			connection.collection('bookings').countDocuments({
				tourId: new Types.ObjectId(tour.id),
				bookingStatus: { $in: ['PENDING', 'CONFIRMED'] },
			});
		const cancelTour = { agent: updateTour, admin: adminUpdate };

		// One booking in each open state. The confirmed ones take three of the seats.
		async function openStates() {
			const tour = await createTour(6);
			const pending = await createBooking(tour, 1);
			const unpaid = await createBooking(tour, 2);
			const paid = await createBooking(tour, 1);
			for (const booking of [unpaid, paid])
				expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			expect((await bookingAction('payBooking', paid._id, user.token)).errors).toBeUndefined();
			await expectSeats(tour, 3, 2, 'ACTIVE');
			return { tour, pending, unpaid, paid };
		}

		it.each(['agent', 'admin'] as const)('are cancelled or refunded when an %s cancels the tour', async (role) => {
			const { tour, pending, unpaid, paid } = await openStates();
			const [closed, other] = [await createBooking(tour, 1), await createBooking(await createTour(2), 1)];
			expect((await cancel(closed._id, user.token)).errors).toBeUndefined();
			const untouched = [await storedBooking(closed._id), await storedBooking(other._id)];
			const before = await storedBooking(paid._id);
			const member = await connection.collection('members').findOne({ _id: new Types.ObjectId(user.id) });

			expect((await cancelTour[role]({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
			for (const booking of [pending, unpaid]) {
				const stored = await storedBooking(booking._id);
				expect(stored).toMatchObject({
					bookingStatus: 'CANCELLED',
					paymentStatus: 'UNPAID',
					cancellationReason: reason,
				});
				expect(stored?.cancelledAt).toBeInstanceOf(Date);
				expect(stored).not.toHaveProperty('refundReference');
			}
			const refunded = await storedBooking(paid._id);
			expect(refunded).toMatchObject({ bookingStatus: 'CANCELLED', paymentStatus: 'REFUNDED', refundReason: reason });
			expect(refunded?.refundReference).toMatch(/^REF-/);
			expect(refunded?.cancelledAt).toBeInstanceOf(Date);
			expect(refunded).toMatchObject({ paymentReference: before?.paymentReference, paidAt: before?.paidAt });
			await expectSeats(tour, 6, 0, 'CANCELLED');
			expect((await tours().findOne({ _id: new Types.ObjectId(tour.id) }))?.tourAvailableDates[0].availableSeats).toBe(
				6,
			);
			expect([await storedBooking(closed._id), await storedBooking(other._id)]).toEqual(untouched);
			expect(await connection.collection('members').findOne({ _id: new Types.ObjectId(user.id) })).toEqual(member);
			expect((await refund(paid._id)).errors?.[0].extensions?.code).toBe('NOT_FOUND');
		});

		it('give their seats back to the right departure', async () => {
			const tour = await createTour(3);
			const second = new Types.ObjectId();
			const startDate = new Date(+tour.startDate + 86400000);
			const date = { _id: second, startDate, endDate: new Date(+startDate + 86400000), availableSeats: 5 };
			await tours().updateOne(
				{ _id: new Types.ObjectId(tour.id) },
				{ $push: { tourAvailableDates: date }, $set: { tourAvailableSeats: 8 } },
			);
			for (const [dateId, people] of [
				[tour.dateId, 1],
				[second.toHexString(), 2],
				[second.toHexString(), 1],
			] as const) {
				const booking = await createBooking({ ...tour, dateId }, people);
				expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			}
			const seats = async () => {
				const stored = (await tours().findOne({ _id: new Types.ObjectId(tour.id) }))!;
				const each = stored.tourAvailableDates.map((one) => one.availableSeats);
				return [stored.tourAvailableSeats, stored.tourBookingCount, ...each];
			};
			expect(await seats()).toEqual([4, 3, 2, 2]);
			expect((await updateTour({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
			expect(await seats()).toEqual([8, 0, 3, 5]);
		});

		it('leaves a paid trip that has begun and a completed trip to the admin', async () => {
			const { tour, pending, unpaid, paid } = await openStates();
			const completed = await createBooking(tour, 1);
			const began = { selectedDate: new Date(Date.now() - 3600000) };
			await setBooking(completed, { bookingStatus: 'COMPLETED', paymentStatus: 'PAID' });
			for (const booking of [pending, unpaid, paid]) await setBooking(booking, began);
			expect((await updateTour({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
			expect(await Promise.all([pending, unpaid, paid, completed].map(statusOf))).toEqual([
				'CANCELLED UNPAID',
				'CANCELLED UNPAID',
				'CONFIRMED PAID',
				'COMPLETED PAID',
			]);
			await expectSeats(tour, 5, 1, 'CANCELLED');
			// The filters that show an admin which refunds are still to be decided.
			const undecided = async () => {
				const search = { bookingStatus: 'CONFIRMED', paymentStatus: 'PAID', tourStatus: 'CANCELLED', tourId: tour.id };
				const result = await graphql<{ getAllBookingsByAdmin: { list: Array<{ _id: string }> } }>(
					'query Undecided($input: AllBookingsInquiry!) { getAllBookingsByAdmin(input: $input) { list { _id } } }',
					{ input: { page: 1, limit: 10, search } },
					adminToken,
				);
				return result.data?.getAllBookingsByAdmin.list.map(({ _id }) => _id);
			};
			expect(await undecided()).toEqual([paid._id]);
			expect((await refund(paid._id)).errors).toBeUndefined();
			await expectSeats(tour, 6, 0, 'CANCELLED');
			expect(await undecided()).toEqual([]);
		});

		it('are also cancelled while a new version of the tour waits, even without their departure', async () => {
			for (const status of ['PENDING', 'DRAFT']) {
				const tour = await createTour(2);
				const booking = await createBooking(tour, 1);
				expect((await updateTour({ tourId: tour.id, tourStatus: 'PENDING' })).errors).toBeUndefined();
				const startDate = new Date(+tour.startDate + 86400000).toISOString();
				const moved = { startDate, endDate: new Date(+tour.endDate + 86400000).toISOString(), availableSeats: 2 };
				expect((await updateTour({ tourId: tour.id, tourAvailableDates: [moved] })).errors).toBeUndefined();
				if (status === 'DRAFT')
					expect((await adminUpdate({ tourId: tour.id, tourStatus: status })).errors).toBeUndefined();
				expect((await updateTour({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
				expect(await statusOf(booking)).toBe('CANCELLED UNPAID');
				await expectSeats(tour, 2, 0, 'CANCELLED');
			}
		});

		it('stay unchanged together with the tour if the cancellation cannot be saved', async () => {
			for (const act of [updateTour, adminUpdate]) {
				const { tour, pending, unpaid, paid } = await openStates();
				const model = app.get<Model<StoredTour>>(getModelToken('Tour'));
				const spy = jest.spyOn(model, 'findOneAndUpdate').mockImplementationOnce(() => {
					throw new Error('Injected failure');
				});
				try {
					const failed = await act({ tourId: tour.id, tourStatus: 'CANCELLED' });
					expect(failed.errors?.[0].extensions?.code).toBe('INTERNAL_SERVER_ERROR');
				} finally {
					spy.mockRestore();
				}
				expect(await Promise.all([pending, unpaid, paid].map(statusOf))).toEqual([
					'PENDING UNPAID',
					'CONFIRMED UNPAID',
					'CONFIRMED PAID',
				]);
				await expectSeats(tour, 3, 2, 'ACTIVE');
			}
		});

		// Every delay is its own test, because one round takes several seconds and each test has its own time limit.
		it.each([0, 10, 20, 30, 40, 50])(
			'are never left behind by bookings, confirmations and payments %i ms before the cancellation',
			async (delay) => {
				const { tour, pending, unpaid } = await openStates();
				const input = { tourId: tour.id, tourDateId: tour.dateId, numberOfPeople: 1 };
				const book = () => inputAction('createBooking', 'BookingInput', input, user.token);
				const [cancelled] = await Promise.all([
					new Promise((done) => setTimeout(done, delay)).then(() =>
						updateTour({ tourId: tour.id, tourStatus: 'CANCELLED' }),
					),
					bookingAction('confirmBooking', pending._id, agent.token),
					bookingAction('payBooking', unpaid._id, user.token),
					book(),
					book(),
					book(),
				]);
				expect(cancelled.errors).toBeUndefined();
				expect(await openBookings(tour)).toBe(0);
				await expectSeats(tour, 6, 0, 'CANCELLED');
			},
		);

		it('of a tour that was cancelled earlier are closed when an admin sends the status again', async () => {
			const { tour } = await openStates();
			await setTourStatus(tour, 'CANCELLED');
			expect((await updateTour({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors?.[0].extensions?.code).toBe(
				'FORBIDDEN',
			);
			expect(await openBookings(tour)).toBe(3);
			expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
			expect(await openBookings(tour)).toBe(0);
			await expectSeats(tour, 6, 0, 'CANCELLED');
		});
	});

	describe('declined refunds', () => {
		const reason = 'The trip took place as planned';
		const code = (result: Response<unknown>) => result.errors?.[0].extensions?.code;
		const tourOf = (tour: Fixture) =>
			connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });

		// A paid trip that is over, on a tour that was cancelled after the departure.
		async function openDecision() {
			const fixture = await paidFixture();
			await expireDates(fixture.tour, fixture.booking._id);
			expect((await updateTour({ tourId: fixture.tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
			return fixture;
		}

		it('complete the booking, stay paid and tell everyone the reason', async () => {
			const { tour, booking } = await openDecision();
			const [before, tourBefore] = [await storedBooking(booking._id), await tourOf(tour)];
			const declined = await decline(booking._id, adminToken, `  ${reason}  `);
			expect(declined.errors).toBeUndefined();
			expect(declined.data?.declineRefundByAdmin).toMatchObject({ bookingStatus: 'COMPLETED', paymentStatus: 'PAID' });
			const after = await storedBooking(booking._id);
			const { updatedAt, ...expected } = {
				...before,
				bookingStatus: 'COMPLETED',
				refundDeclineReason: reason,
				refundDeclinedAt: expect.any(Date) as Date,
				completedAt: expect.any(Date) as Date,
			} as Record<string, unknown>;
			expect(updatedAt).toBeInstanceOf(Date);
			expect(after).toEqual({ ...expected, updatedAt: expect.any(Date) as Date });
			// Only the internal version of the tour changes; the seats stay used.
			expect(await tourOf(tour)).toEqual({ ...tourBefore, __v: (tourBefore?.__v ?? 0) + 1 });

			const search = { bookingStatus: 'COMPLETED' };
			for (const [list, type, token] of [
				['getMyBookings', 'MyBookingsInquiry', user.token],
				['getAgentBookings', 'AgentBookingsInquiry', agent.token],
				['getAllBookingsByAdmin', 'AllBookingsInquiry', adminToken],
			]) {
				const result = await graphql<Record<string, { list: Array<Record<string, unknown>> }>>(
					`query List($input: ${type}!) { ${list}(input: $input) { list { _id refundDeclineReason refundDeclinedAt } } }`,
					{ input: { page: 1, limit: 100, search } },
					token,
				);
				expect(result.data?.[list].list.find(({ _id }) => _id === booking._id)).toEqual({
					_id: booking._id,
					refundDeclineReason: reason,
					refundDeclinedAt: after?.refundDeclinedAt?.toISOString(),
				});
			}
		});

		it('allow a review and a later refund that keeps the declined decision', async () => {
			const { tour, booking } = await openDecision();
			expect((await decline(booking._id)).errors).toBeUndefined();
			const review = await graphql<{ createReview: { _id: string } }>(
				'mutation Review($input: ReviewInput!) { createReview(input: $input) { _id } }',
				{ input: { bookingId: booking._id, reviewRating: 4, reviewComment: 'It took place' } },
				user.token,
			);
			expect(review.errors).toBeUndefined();
			expect((await refund(booking._id)).errors).toBeUndefined();
			expect(await storedBooking(booking._id)).toMatchObject({
				bookingStatus: 'COMPLETED',
				paymentStatus: 'REFUNDED',
				refundDeclineReason: reason,
			});
			expect(code(await decline(booking._id))).toBe('CONFLICT');
			await expectSeats(tour, 1, 1, 'CANCELLED');
		});

		it('are refused without changes unless a paid trip has ended on a cancelled tour', async () => {
			const { tour, booking } = await openDecision();
			const set = (values: Record<string, unknown>) =>
				connection.collection('bookings').updateOne({ _id: new Types.ObjectId(booking._id) }, { $set: values });
			const refused = async (expected: string, act = () => decline(booking._id)) => {
				const [before, tourBefore] = [await storedBooking(booking._id), await tourOf(tour)];
				expect(code(await act())).toBe(expected);
				expect(await storedBooking(booking._id)).toEqual(before);
				expect(await tourOf(tour)).toEqual(tourBefore);
			};
			for (const token of [user.token, otherUser.token, agent.token, otherAgent.token])
				await refused('FORBIDDEN', () => decline(booking._id, token));
			await refused('UNAUTHENTICATED', () => decline(booking._id, ''));
			for (const text of ['', '  no  ', 'x'.repeat(501)])
				await refused('BAD_REQUEST', () => decline(booking._id, adminToken, text));
			await refused('BAD_REQUEST', () => decline('not-an-id'));
			await refused('NOT_FOUND', () => decline(new Types.ObjectId().toHexString()));

			for (const status of ['DRAFT', 'PENDING', 'ACTIVE', 'SOLD_OUT', 'COMPLETED']) {
				await setTourStatus(tour, status);
				await refused('BAD_REQUEST');
			}
			await setTourStatus(tour, 'CANCELLED');
			await set({ selectedEndDate: new Date(Date.now() + 86400000) });
			await refused('BAD_REQUEST');
			await set({ selectedEndDate: new Date(Date.now() - 86400000) });
			for (const [bookingStatus, paymentStatus] of [
				['PENDING', 'UNPAID'],
				['CONFIRMED', 'UNPAID'],
				['CANCELLED', 'REFUNDED'],
				['COMPLETED', 'PAID'],
			]) {
				await set({ bookingStatus, paymentStatus });
				await refused('CONFLICT');
			}
			await set({ bookingStatus: 'CONFIRMED', paymentStatus: 'PAID' });
			expect((await decline(booking._id)).errors).toBeUndefined();
		});

		it('are saved once when two admins decline at the same moment', async () => {
			const { booking } = await openDecision();
			const results = await Promise.all([
				decline(booking._id, adminToken, 'First reason'),
				decline(booking._id, adminToken, 'Second reason'),
			]);
			const winner = results.findIndex((result) => result.data?.declineRefundByAdmin);
			expect(results.map(code).filter(Boolean)).toEqual(['CONFLICT']);
			expect((await storedBooking(booking._id))?.refundDeclineReason).toBe(['First reason', 'Second reason'][winner]);
		});

		it('are refused with CONFLICT when a refund is saved first', async () => {
			const { tour, booking } = await openDecision();
			const model = app.get<Model<StoredTour>>(getModelToken('Tour')) as unknown as TourEligibilityModel;
			const original = model.updateOne.bind(model) as TourEligibilityModel['updateOne'];
			const spy = jest.spyOn(model, 'updateOne').mockImplementationOnce((filter, update, options) => {
				const query = original(filter, update, options);
				const execute = query.exec.bind(query) as typeof query.exec;
				jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
					expect((await refund(booking._id)).errors).toBeUndefined();
					return execute();
				});
				return query;
			});
			try {
				expect(code(await decline(booking._id))).toBe('CONFLICT');
				expect(spy).toHaveBeenCalled();
			} finally {
				spy.mockRestore();
			}
			const stored = await storedBooking(booking._id);
			expect(stored).toMatchObject({ bookingStatus: 'CANCELLED', paymentStatus: 'REFUNDED' });
			expect(stored).not.toHaveProperty('refundDeclineReason');
			await expectSeats(tour, 2, 0, 'CANCELLED');
		});

		it('count as refunded later when a simultaneous refund is saved second', async () => {
			const { tour, booking } = await openDecision();
			const model = app.get<Model<StoredTour>>(getModelToken('Tour'));
			const original = model.findOneAndUpdate.bind(model) as typeof model.findOneAndUpdate;
			const spy = jest
				.spyOn(model, 'findOneAndUpdate')
				.mockImplementationOnce((...args: Parameters<typeof model.findOneAndUpdate>) => {
					const query = original(...args);
					const execute = query.exec.bind(query) as typeof query.exec;
					jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
						expect((await decline(booking._id)).errors).toBeUndefined();
						return execute();
					});
					return query;
				});
			try {
				expect((await refund(booking._id)).errors).toBeUndefined();
				expect(spy).toHaveBeenCalled();
			} finally {
				spy.mockRestore();
			}
			expect(await storedBooking(booking._id)).toMatchObject({
				bookingStatus: 'COMPLETED',
				paymentStatus: 'REFUNDED',
				refundDeclineReason: reason,
			});
			// The trip took place, so its seats are not given back a second time.
			await expectSeats(tour, 1, 1, 'CANCELLED');
		});
	});

	it('permits coherent availability edits before publication', async () => {
		for (const status of ['DRAFT', 'PENDING']) {
			const tour = await createTour(2, status);
			const edited = await updateTour({
				tourId: tour.id,
				tourAvailableSeats: 3,
				tourAvailableDates: [
					{ startDate: tour.startDate.toISOString(), endDate: tour.endDate.toISOString(), availableSeats: 3 },
				],
			});
			expect(edited.errors).toBeUndefined();
			const stored = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
			expect(stored?.tourAvailableSeats).toBe(3);
			expect(stored?.tourAvailableDates[0].availableSeats).toBe(3);
		}
	});

	it('completes only a paid booking after its end date without releasing consumed seats', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('completeBooking', booking._id, agent.token)).errors).toBeDefined();
		expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
		expect((await bookingAction('completeBooking', booking._id, agent.token)).errors).toBeDefined();
		// Advance only this isolated fixture's dates; no clock or development records are changed.
		await connection.collection('bookings').updateOne(
			{ _id: new Types.ObjectId(booking._id) },
			{
				$set: { selectedDate: new Date(Date.now() - 172800000), selectedEndDate: new Date(Date.now() - 86400000) },
			},
		);
		expect((await bookingAction('completeBooking', booking._id, agent.token)).data?.completeBooking.bookingStatus).toBe(
			'COMPLETED',
		);
		expect((await bookingAction('completeBooking', booking._id, agent.token)).errors).toBeDefined();
		await expectSeats(tour, 1, 1, 'ACTIVE');
	});

	it('rejects admin completion while any departure is still running or upcoming', async () => {
		for (const status of ['ACTIVE', 'SOLD_OUT']) {
			const tour = await createTour(status === 'ACTIVE' ? 2 : 0, status);
			const blocked = await adminUpdate({ tourId: tour.id, tourStatus: 'COMPLETED' });
			expect(blocked.errors?.[0].extensions?.code).toBe('CONFLICT');
			expect(blocked.errors?.[0].message).toBe('Cannot complete a tour before all departures have ended.');
			await expectSeats(tour, status === 'ACTIVE' ? 2 : 0, 0, status);
		}
	});

	it('blocks admin completion for pending, unpaid confirmed, and paid confirmed bookings after departures end', async () => {
		for (const state of ['PENDING', 'UNPAID', 'PAID']) {
			const tour = await createTour(2);
			const booking = await createBooking(tour, 1);
			if (state !== 'PENDING') {
				expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			}
			if (state === 'PAID') expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
			await endDepartures(tour);
			const blocked = await adminUpdate({ tourId: tour.id, tourStatus: 'COMPLETED', tourFeatured: true });
			expect(blocked.errors?.[0].extensions?.code).toBe('CONFLICT');
			expect(blocked.errors?.[0].message).toBe('Cannot complete a tour with unsettled bookings.');
			await expectSeats(tour, state === 'PENDING' ? 2 : 1, state === 'PENDING' ? 0 : 1, 'ACTIVE');
			expect(await storedBooking(booking._id)).toMatchObject({
				bookingStatus: state === 'PENDING' ? 'PENDING' : 'CONFIRMED',
				paymentStatus: state === 'PAID' ? 'PAID' : 'UNPAID',
			});
		}
	});

	it('allows admin completion after departures end and bookings are settled without releasing consumed seats', async () => {
		const tour = await createTour(1);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
		await endDepartures(tour);
		await connection
			.collection('bookings')
			.updateOne(
				{ _id: new Types.ObjectId(booking._id) },
				{ $set: { selectedDate: new Date(Date.now() - 172800000), selectedEndDate: new Date(Date.now() - 86400000) } },
			);
		expect((await bookingAction('completeBooking', booking._id, agent.token)).errors).toBeUndefined();
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'COMPLETED' })).errors).toBeUndefined();
		await expectSeats(tour, 0, 1, 'COMPLETED');
		expect(await storedBooking(booking._id)).toMatchObject({ bookingStatus: 'COMPLETED', paymentStatus: 'PAID' });
		const emptyTour = await createTour(2);
		await endDepartures(emptyTour);
		expect((await adminUpdate({ tourId: emptyTour.id, tourStatus: 'COMPLETED' })).errors).toBeUndefined();
		await expectSeats(emptyTour, 2, 0, 'COMPLETED');
	});

	it('requires an admin token for tour status changes', async () => {
		const tour = await createTour(2);
		for (const token of [user.token, agent.token]) {
			expect(
				(await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' }, token)).errors?.[0].extensions?.code,
			).toBe('FORBIDDEN');
		}
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' }, '')).errors?.[0].extensions?.code).toBe(
			'UNAUTHENTICATED',
		);
		await expectSeats(tour, 2, 0, 'ACTIVE');
	});

	it('preserves manual cancellation and refund for tours that were cancelled with open bookings earlier', async () => {
		for (const paid of [false, true]) {
			const tour = await createTour(1);
			const booking = await createBooking(tour, 1);
			expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			if (paid) expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
			await setTourStatus(tour, 'CANCELLED');
			await expectSeats(tour, 0, 1, 'CANCELLED');
			expect(await storedBooking(booking._id)).toMatchObject({
				bookingStatus: 'CONFIRMED',
				paymentStatus: paid ? 'PAID' : 'UNPAID',
			});
			const settled = paid
				? await inputAction(
						'refundBookingByAdmin',
						'BookingRefundInput',
						{ bookingId: booking._id, refundReason: 'Cancelled tour refund' },
						adminToken,
					)
				: await cancel(booking._id, user.token);
			expect(settled.errors).toBeUndefined();
			await expectSeats(tour, 1, 0, 'CANCELLED');
			expect(await storedBooking(booking._id)).toMatchObject({
				bookingStatus: 'CANCELLED',
				paymentStatus: paid ? 'REFUNDED' : 'UNPAID',
			});
		}
	});

	it('revalidates publication when a same-status availability edit commits after the admin read', async () => {
		const tour = await createTour(2, 'PENDING');
		const model = app.get<Model<StoredTour>>(getModelToken('Tour'));
		const original = model.findOneAndUpdate.bind(model) as typeof model.findOneAndUpdate;
		let editCommitted = false;
		// Intercept scheduling only; both writes and the transaction retry use the real database.
		const spy = jest
			.spyOn(model, 'findOneAndUpdate')
			.mockImplementationOnce((...args: Parameters<typeof model.findOneAndUpdate>) => {
				const query = original(...args);
				const execute = query.exec.bind(query) as typeof query.exec;
				jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
					await connection
						.collection('tours')
						.updateOne(
							{ _id: new Types.ObjectId(tour.id) },
							{ $set: { tourAvailableSeats: 0, 'tourAvailableDates.0.availableSeats': 0 } },
						);
					editCommitted = true;
					return execute();
				});
				return query;
			});
		try {
			const published = await adminUpdate({ tourId: tour.id, tourStatus: 'ACTIVE' });
			expect(editCommitted).toBe(true);
			expect(published.errors?.[0].extensions?.code).toBe('BAD_REQUEST');
			await expectSeats(tour, 0, 0, 'PENDING');
		} finally {
			spy.mockRestore();
		}
	});

	it('expires unpaid pending bookings without changing seats or member counters', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		await expireDates(tour, booking._id);
		const memberBefore = await connection.collection('members').findOne({ _id: new Types.ObjectId(user.id) });
		expect((await expire(booking._id)).data?.expireBookingByAdmin).toMatchObject({
			bookingStatus: 'CANCELLED',
			paymentStatus: 'UNPAID',
		});
		expect(await storedBooking(booking._id)).toMatchObject({
			cancellationReason: 'Expired unpaid booking after departure.',
		});
		expect((await storedBooking(booking._id))?.cancelledAt).toBeInstanceOf(Date);
		await expectSeats(tour, 2, 0, 'ACTIVE');
		expect(await connection.collection('members').findOne({ _id: new Types.ObjectId(user.id) })).toEqual(memberBefore);
		expect((await expire(booking._id)).errors?.[0].extensions?.code).toBe('NOT_FOUND');
		await expectSeats(tour, 2, 0, 'ACTIVE');
	});

	it('restores confirmed expiry seats once on active, sold-out, and cancelled tours', async () => {
		for (const status of ['ACTIVE', 'SOLD_OUT', 'CANCELLED']) {
			const tour = await createTour(status === 'SOLD_OUT' ? 1 : 2);
			const booking = await createBooking(tour, 1);
			expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			if (status === 'CANCELLED') await setTourStatus(tour, status);
			await expireDates(tour, booking._id);
			expect((await expire(booking._id)).errors).toBeUndefined();
			await expectSeats(tour, status === 'SOLD_OUT' ? 1 : 2, 0, status === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE');
			expect((await expire(booking._id)).errors).toBeDefined();
			await expectSeats(tour, status === 'SOLD_OUT' ? 1 : 2, 0, status === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE');
			if (status !== 'CANCELLED') {
				const newBooking = await inputAction(
					'createBooking',
					'BookingInput',
					{ tourId: tour.id, tourDateId: tour.dateId, numberOfPeople: 1 },
					user.token,
				);
				expect(newBooking.errors).toBeDefined();
			}
		}
	});

	it('rejects future, paid, terminal, missing, and invalid expiry targets without changing records', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		const before = await storedBooking(booking._id);
		expect((await expire(booking._id)).errors?.[0].extensions?.code).toBe('BAD_REQUEST');
		expect(await storedBooking(booking._id)).toEqual(before);
		expect((await expire('invalid')).errors?.[0].extensions?.code).toBe('BAD_REQUEST');
		expect((await expire(new Types.ObjectId().toHexString())).errors?.[0].extensions?.code).toBe('NOT_FOUND');
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
		await expireDates(tour, booking._id);
		for (const state of ['CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED']) {
			await connection
				.collection('bookings')
				.updateOne(
					{ _id: new Types.ObjectId(booking._id) },
					{ $set: { bookingStatus: state, paymentStatus: state === 'CONFIRMED' ? 'PAID' : 'UNPAID' } },
				);
			const stored = await storedBooking(booking._id);
			expect((await expire(booking._id)).errors?.[0].extensions?.code).toBe('NOT_FOUND');
			expect(await storedBooking(booking._id)).toEqual(stored);
			await expectSeats(tour, 1, 1, 'ACTIVE');
		}
	});

	it('requires a current active admin token for expiry', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		await expireDates(tour, booking._id);
		for (const token of [user.token, agent.token])
			expect((await expire(booking._id, token)).errors?.[0].extensions?.code).toBe('FORBIDDEN');
		expect((await expire(booking._id, '')).errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
		const admin = await connection.collection('members').findOne({ memberType: MemberType.ADMIN });
		if (!admin) throw new Error('Missing disposable admin');
		await connection.collection('members').updateOne({ _id: admin._id }, { $set: { memberStatus: 'BLOCK' } });
		try {
			expect((await expire(booking._id)).errors?.[0].extensions?.code).toBe('FORBIDDEN');
			expect(await storedBooking(booking._id)).toMatchObject({ bookingStatus: 'PENDING' });
			await expectSeats(tour, 2, 0, 'ACTIVE');
		} finally {
			await connection.collection('members').updateOne({ _id: admin._id }, { $set: { memberStatus: 'ACTIVE' } });
		}
	});

	it('does not double-restore seats when expiry requests race', async () => {
		const tour = await createTour(1);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		await expireDates(tour, booking._id);
		const results = await Promise.all([expire(booking._id), expire(booking._id)]);
		expect(results.filter((result) => result.data?.expireBookingByAdmin)).toHaveLength(1);
		expect(results.filter((result) => result.errors?.length)).toHaveLength(1);
		await expectSeats(tour, 1, 0, 'ACTIVE');
	});

	it('rejects missing departures, unsupported tour statuses, and inconsistent counters atomically', async () => {
		for (const corruption of [
			{ tourAvailableDates: [] },
			{ tourBookingCount: 0 },
			{ tourAvailableSeats: 10 },
			{ tourStatus: 'COMPLETED' },
		]) {
			const tour = await createTour(2);
			const booking = await createBooking(tour, 1);
			expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
			await expireDates(tour, booking._id);
			await connection.collection('tours').updateOne({ _id: new Types.ObjectId(tour.id) }, { $set: corruption });
			const before = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
			expect((await expire(booking._id)).errors?.[0].extensions?.code).toBe('CONFLICT');
			expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual(before);
			expect(await storedBooking(booking._id)).toMatchObject({ bookingStatus: 'CONFIRMED', paymentStatus: 'UNPAID' });
		}
	});

	it('allows tour completion after all expired unpaid bookings have been settled', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		await expireDates(tour, booking._id);
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'COMPLETED' })).errors?.[0].extensions?.code).toBe(
			'CONFLICT',
		);
		expect((await expire(booking._id)).errors).toBeUndefined();
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'COMPLETED' })).errors).toBeUndefined();
		await expectSeats(tour, 2, 0, 'COMPLETED');
	});

	it('rejects payment when expiry commits after the payment read and rolls back its eligibility write', async () => {
		const tour = await createTour(2);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		const model = app.get<Model<StoredTour>>(getModelToken('Tour')) as unknown as TourEligibilityModel;
		const original = model.updateOne.bind(model) as TourEligibilityModel['updateOne'];
		let expired = false;
		// Schedule real expiry during payment; no database write or response is mocked.
		const spy = jest.spyOn(model, 'updateOne').mockImplementationOnce((filter, update, options) => {
			const query = original(filter, update, options);
			const execute = query.exec.bind(query) as typeof query.exec;
			jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
				await expireDates(tour, booking._id);
				expect((await expire(booking._id)).errors).toBeUndefined();
				expired = true;
				return execute();
			});
			return query;
		});
		try {
			const result = await bookingAction('payBooking', booking._id, user.token);
			expect(expired).toBe(true);
			expect(result.errors).toBeDefined();
			expect(await storedBooking(booking._id)).toMatchObject({ bookingStatus: 'CANCELLED', paymentStatus: 'UNPAID' });
			expect((await storedBooking(booking._id))?.paymentReference).toBeUndefined();
			await expectSeats(tour, 2, 0, 'ACTIVE');
		} finally {
			spy.mockRestore();
		}
	});

	it('rolls back restored seats when the booking changes before the final expiry write', async () => {
		const tour = await createTour(1);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		await expireDates(tour, booking._id);
		const before = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		const model = app.get<Model<StoredBooking>>(getModelToken('Booking'));
		const original = model.findOneAndUpdate.bind(model) as typeof model.findOneAndUpdate;
		let changed = false;
		// Inject a competing write to this disposable fixture after the transactional seat restoration.
		// This is a real MongoDB write used for fault injection, not a simulated payment API response.
		const spy = jest
			.spyOn(model, 'findOneAndUpdate')
			.mockImplementationOnce((...args: Parameters<typeof model.findOneAndUpdate>) => {
				const query = original(...args);
				const execute = query.exec.bind(query) as typeof query.exec;
				jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
					await connection
						.collection('bookings')
						.updateOne({ _id: new Types.ObjectId(booking._id) }, { $set: { paymentStatus: 'PAID' } });
					changed = true;
					return execute();
				});
				return query;
			});
		try {
			expect((await expire(booking._id)).errors).toBeDefined();
			expect(changed).toBe(true);
			expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual(before);
			expect(await storedBooking(booking._id)).toMatchObject({ bookingStatus: 'CONFIRMED', paymentStatus: 'PAID' });
			expect((await storedBooking(booking._id))?.cancelledAt).toBeUndefined();
		} finally {
			spy.mockRestore();
		}
	});

	it('refunds cancelled paid bookings after departure or end exactly once without reopening the tour', async () => {
		for (const ended of [false, true]) {
			const { tour, booking } = await paidFixture();
			await expireDates(tour, booking._id);
			if (!ended) {
				await connection
					.collection('bookings')
					.updateOne(
						{ _id: new Types.ObjectId(booking._id) },
						{ $set: { selectedEndDate: new Date(Date.now() + 86400000) } },
					);
			}
			expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
			const before = await storedBooking(booking._id);
			const tourBefore = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
			for (const token of [user.token, agent.token, '']) {
				expect((await refund(booking._id, token)).errors).toBeDefined();
			}
			expect((await bookingAction('completeBooking', booking._id, agent.token)).errors?.[0].extensions?.code).toBe(
				'BAD_REQUEST',
			);
			expect(await storedBooking(booking._id)).toEqual(before);
			expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual(tourBefore);
			const results = await Promise.all([refund(booking._id), refund(booking._id)]);
			expect(results.filter((result) => result.data?.refundBookingByAdmin)).toHaveLength(1);
			expect(await storedBooking(booking._id)).toMatchObject({ bookingStatus: 'CANCELLED', paymentStatus: 'REFUNDED' });
			expect((await storedBooking(booking._id))?.refundReference).toBeTruthy();
			await expectSeats(tour, 2, 0, 'CANCELLED');
			expect((await refund(booking._id)).errors).toBeDefined();
			await expectSeats(tour, 2, 0, 'CANCELLED');
		}
	});

	it('keeps departed ACTIVE and SOLD_OUT bookings ineligible for refunds', async () => {
		for (const seats of [1, 2]) {
			const { tour, booking } = await paidFixture(seats);
			await expireDates(tour, booking._id);
			const before = await storedBooking(booking._id);
			const tourBefore = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
			expect((await refund(booking._id)).errors).toBeDefined();
			expect(await storedBooking(booking._id)).toEqual(before);
			expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual(tourBefore);
		}
	});

	it('completes SOLD_OUT bookings using legacy end-date fallback without changing seats or public timestamp', async () => {
		const { tour, booking } = await paidFixture(1);
		await expireDates(tour, booking._id);
		await connection
			.collection('bookings')
			.updateOne({ _id: new Types.ObjectId(booking._id) }, { $unset: { selectedEndDate: '' } });
		const before = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		expect((await bookingAction('completeBooking', booking._id, agent.token)).errors).toBeUndefined();
		await expectSeats(tour, 0, 1, 'SOLD_OUT');
		const after = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		expect(after?.updatedAt).toEqual(before?.updatedAt);
		expect(after?.__v).toBe((before?.__v ?? 0) + 1);
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
		// A financial correction preserves the completed trip and consumed capacity.
		expect((await refund(booking._id)).data?.refundBookingByAdmin).toMatchObject({
			bookingStatus: 'COMPLETED',
			paymentStatus: 'REFUNDED',
		});
		await expectSeats(tour, 0, 1, 'CANCELLED');
	});

	it('rejects completion when cancellation commits before its tour write, including concurrent refund', async () => {
		for (const settle of [false, true]) {
			const { tour, booking } = await paidFixture();
			await expireDates(tour, booking._id);
			const model = app.get<Model<StoredTour>>(getModelToken('Tour')) as unknown as TourEligibilityModel;
			const original = model.updateOne.bind(model) as TourEligibilityModel['updateOne'];
			let cancelled = false;
			// Intercept scheduling only: cancellation, refund and completion all execute real MongoDB writes.
			const spy = jest.spyOn(model, 'updateOne').mockImplementationOnce((filter, update, options) => {
				const query = original(filter, update, options);
				const execute = query.exec.bind(query) as typeof query.exec;
				jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
					expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
					if (settle) expect((await refund(booking._id)).errors).toBeUndefined();
					cancelled = true;
					return execute();
				});
				return query;
			});
			try {
				expect((await bookingAction('completeBooking', booking._id, agent.token)).errors).toBeDefined();
				expect(cancelled).toBe(true);
				expect(await storedBooking(booking._id)).toMatchObject({
					bookingStatus: settle ? 'CANCELLED' : 'CONFIRMED',
					paymentStatus: settle ? 'REFUNDED' : 'PAID',
				});
				await expectSeats(tour, settle ? 2 : 1, settle ? 0 : 1, 'CANCELLED');
			} finally {
				spy.mockRestore();
			}
		}
	});

	it('rolls back refund seat restoration when its final booking write loses eligibility', async () => {
		const { tour, booking } = await paidFixture();
		await expireDates(tour, booking._id);
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
		const before = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		const model = app.get<Model<StoredBooking>>(getModelToken('Booking'));
		const original = model.findOneAndUpdate.bind(model) as typeof model.findOneAndUpdate;
		let changed = false;
		// Fault injection on a disposable booking, not a mocked API response or valid lifecycle transition.
		const spy = jest
			.spyOn(model, 'findOneAndUpdate')
			.mockImplementationOnce((...args: Parameters<typeof model.findOneAndUpdate>) => {
				const query = original(...args);
				const execute = query.exec.bind(query) as typeof query.exec;
				jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
					await connection
						.collection('bookings')
						.updateOne({ _id: new Types.ObjectId(booking._id) }, { $set: { paymentStatus: 'UNPAID' } });
					changed = true;
					return execute();
				});
				return query;
			});
		try {
			expect((await refund(booking._id)).errors).toBeDefined();
			expect(changed).toBe(true);
			expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual(before);
			expect((await storedBooking(booking._id))?.refundReference).toBeUndefined();
		} finally {
			spy.mockRestore();
		}
	});

	it('refunds a completed booking once while preserving trip, payment history, reviews and counters', async () => {
		const { tour, booking } = await completedFixture();
		const review = await graphql<{ createReview: { _id: string } }>(
			'mutation Review($input: ReviewInput!) { createReview(input: $input) { _id } }',
			{ input: { bookingId: booking._id, reviewRating: 4, reviewComment: 'Completed trip review' } },
			user.token,
		);
		expect(review.errors).toBeUndefined();
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
		const before = await connection.collection('bookings').findOne({ _id: new Types.ObjectId(booking._id) });
		const tourBefore = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		const reviewBefore = await connection.collection('reviews').findOne({ bookingId: new Types.ObjectId(booking._id) });
		const membersBefore = await connection.collection('members').find({}).sort({ _id: 1 }).toArray();
		for (const token of [user.token, agent.token, '']) {
			expect((await refund(booking._id, token)).errors).toBeDefined();
		}
		expect(await connection.collection('bookings').findOne({ _id: new Types.ObjectId(booking._id) })).toEqual(before);
		const results = await Promise.all([refund(booking._id), refund(booking._id)]);
		expect(results.filter((result) => result.data?.refundBookingByAdmin)).toHaveLength(1);
		const after = await connection.collection('bookings').findOne({ _id: new Types.ObjectId(booking._id) });
		expect(after).toMatchObject({
			bookingStatus: 'COMPLETED',
			paymentStatus: 'REFUNDED',
			refundReason: 'Cancelled departure refund',
		});
		expect(after?.refundReference).toEqual(expect.any(String));
		expect(after?.refundedAt).toBeInstanceOf(Date);
		// Compare every historical field, allowing only the financial correction and update timestamp.
		const financialFields = ['paymentStatus', 'refundReference', 'refundReason', 'refundedAt', 'updatedAt'];
		const history = (record: Record<string, unknown> | null) =>
			Object.fromEntries(Object.entries(record ?? {}).filter(([key]) => !financialFields.includes(key)));
		expect(history(after)).toEqual(history(before));
		expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual({
			...tourBefore,
			__v: Number(tourBefore?.__v ?? 0) + 1,
		});
		expect(await connection.collection('reviews').findOne({ bookingId: new Types.ObjectId(booking._id) })).toEqual(
			reviewBefore,
		);
		expect(await connection.collection('members').find({}).sort({ _id: 1 }).toArray()).toEqual(membersBefore);
		expect((await refund(booking._id)).errors?.[0].extensions?.code).toBe('NOT_FOUND');
		expect(await connection.collection('bookings').findOne({ _id: new Types.ObjectId(booking._id) })).toEqual(after);
		await expectSeats(tour, 1, 1, 'CANCELLED');
	});

	it('rejects new reviews after a completed-booking refund', async () => {
		const { tour, booking } = await completedFixture();
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
		expect((await refund(booking._id)).errors).toBeUndefined();
		const tourBefore = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		const memberBefore = await connection.collection('members').findOne({ _id: new Types.ObjectId(user.id) });
		const result = await graphql(
			'mutation Review($input: ReviewInput!) { createReview(input: $input) { _id } }',
			{ input: { bookingId: booking._id, reviewRating: 4, reviewComment: 'Refunded completed trip' } },
			user.token,
		);
		expect(result.errors?.[0].extensions?.code).toBe('NOT_FOUND');
		expect(await connection.collection('reviews').countDocuments({ bookingId: new Types.ObjectId(booking._id) })).toBe(
			0,
		);
		expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual(tourBefore);
		expect(await connection.collection('members').findOne({ _id: new Types.ObjectId(user.id) })).toEqual(memberBefore);
	});

	it('rejects completed-booking refunds on every other tour status or a missing tour without side effects', async () => {
		for (const status of ['DRAFT', 'PENDING', 'ACTIVE', 'SOLD_OUT', 'COMPLETED', 'MISSING']) {
			const { tour, booking } = await completedFixture();
			// Inject unsupported/missing tour states only in the disposable test database.
			if (status === 'MISSING') await connection.collection('tours').deleteOne({ _id: new Types.ObjectId(tour.id) });
			else
				await connection
					.collection('tours')
					.updateOne({ _id: new Types.ObjectId(tour.id) }, { $set: { tourStatus: status } });
			const before = await connection.collection('bookings').findOne({ _id: new Types.ObjectId(booking._id) });
			const tourBefore = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
			expect((await refund(booking._id)).errors?.[0].extensions?.code).toBe('CONFLICT');
			expect(await connection.collection('bookings').findOne({ _id: new Types.ObjectId(booking._id) })).toEqual(before);
			expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual(tourBefore);
		}
	});

	it('rolls back the completed-refund tour write when the final booking write loses eligibility', async () => {
		const { tour, booking } = await completedFixture();
		expect((await adminUpdate({ tourId: tour.id, tourStatus: 'CANCELLED' })).errors).toBeUndefined();
		const before = await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		const model = app.get<Model<StoredBooking>>(getModelToken('Booking'));
		const original = model.findOneAndUpdate.bind(model) as typeof model.findOneAndUpdate;
		let changed = false;
		// Real competing fixture write for fault injection; API responses are not mocked.
		const spy = jest
			.spyOn(model, 'findOneAndUpdate')
			.mockImplementationOnce((...args: Parameters<typeof model.findOneAndUpdate>) => {
				const query = original(...args);
				const execute = query.exec.bind(query) as typeof query.exec;
				jest.spyOn(query, 'exec').mockImplementationOnce(async () => {
					await connection
						.collection('bookings')
						.updateOne({ _id: new Types.ObjectId(booking._id) }, { $set: { paymentStatus: 'UNPAID' } });
					changed = true;
					return execute();
				});
				return query;
			});
		try {
			expect((await refund(booking._id)).errors).toBeDefined();
			expect(changed).toBe(true);
			expect(await connection.collection('tours').findOne({ _id: new Types.ObjectId(tour.id) })).toEqual(before);
			expect((await storedBooking(booking._id))?.refundReference).toBeUndefined();
		} finally {
			spy.mockRestore();
		}
	});

	// Historical records are seeded only in the disposable database; these are live query tests,
	// not mocked responses or lifecycle-transition tests.
	describe('booking history visibility', () => {
		let historyUser: Actor;
		let historyAgent: Actor;
		const fixtures: Array<{ tour: Fixture; id: string; status: string; payment: string; tourStatus: string }> = [];
		type HistoryBooking = {
			_id: string;
			userId: string;
			agentId: string;
			bookingStatus: string;
			paymentStatus: string;
			unitPrice: number;
			totalPrice: number;
			selectedDate: string;
			selectedEndDate: string;
			paymentReference: string | null;
			refundReference: string | null;
			completedAt: string | null;
			tourData: { _id: string; tourTitle: string; tourStatus: string } | null;
			agentData: { _id: string; memberNick: string } | null;
			userData: { _id: string; memberNick: string } | null;
		};
		type HistoryPage = { list: HistoryBooking[]; metaCounter: Array<{ total: number }> };

		beforeAll(async () => {
			const suffix = new Types.ObjectId().toHexString().slice(-8);
			historyUser = await signup(`hist-user-${suffix}`, MemberType.USER);
			historyAgent = await signup(`hist-agent-${suffix}`, MemberType.AGENT);
			for (const [index, state] of [
				['COMPLETED', 'PAID', 'COMPLETED'],
				['COMPLETED', 'REFUNDED', 'CANCELLED'],
				['CANCELLED', 'UNPAID', 'CANCELLED'],
			].entries()) {
				const [status, payment, tourStatus] = state;
				const tour = await createTour(2, tourStatus);
				const date = new Date(Date.now() - (10 - index) * 86400000);
				await connection.collection('tours').updateOne(
					{ _id: new Types.ObjectId(tour.id) },
					{
						$set: {
							agentId: new Types.ObjectId(historyAgent.id),
							tourAvailableSeats: status === 'COMPLETED' ? 1 : 2,
							tourBookingCount: status === 'COMPLETED' ? 1 : 0,
							'tourAvailableDates.0.availableSeats': status === 'COMPLETED' ? 1 : 2,
							'tourAvailableDates.0.startDate': date,
							'tourAvailableDates.0.endDate': new Date(date.getTime() + 86400000),
						},
					},
				);
				const id = new Types.ObjectId();
				await app.get<Model<unknown>>(getModelToken('Booking')).create({
					_id: id,
					bookingCode: `HISTORY-${id.toHexString()}`,
					userId: new Types.ObjectId(historyUser.id),
					agentId: new Types.ObjectId(historyAgent.id),
					tourId: new Types.ObjectId(tour.id),
					tourDateId: new Types.ObjectId(tour.dateId),
					selectedDate: date,
					selectedEndDate: new Date(date.getTime() + 86400000),
					numberOfPeople: 1,
					unitPrice: 80,
					totalPrice: 80,
					bookingStatus: status,
					paymentStatus: payment,
					...(status === 'COMPLETED'
						? {
								completedAt: new Date(date.getTime() + 86400000),
								paidAt: date,
								paymentReference: `PAY-HISTORY-${index}`,
							}
						: {}),
					...(payment === 'REFUNDED'
						? {
								refundReference: 'REF-HISTORY',
								refundReason: 'Historical financial correction',
								refundedAt: new Date(),
							}
						: {}),
				});
				fixtures.push({ tour, id: id.toHexString(), status, payment, tourStatus });
			}
		});

		function history(action: string, token: string, input: Record<string, unknown> = {}, status = 200) {
			const type =
				action === 'getMyBookings'
					? 'MyBookingsInquiry'
					: action === 'getAgentBookings'
						? 'AgentBookingsInquiry'
						: 'AllBookingsInquiry';
			return graphql<Record<string, HistoryPage>>(
				`query History($input: ${type}!) { ${action}(input: $input) { list {
					_id userId agentId bookingStatus paymentStatus unitPrice totalPrice selectedDate selectedEndDate
					paymentReference refundReference completedAt
					tourData { _id tourTitle tourStatus } agentData { _id memberNick } userData { _id memberNick }
				} metaCounter { total } } }`,
				{ input: { page: 1, limit: 100, sort: 'selectedDate', direction: 'ASC', search: {}, ...input } },
				token,
				status,
			);
		}

		it('shows cancelled, completed and refunded history with financial snapshots to each authorized role', async () => {
			for (const [action, token] of [
				['getMyBookings', historyUser.token],
				['getAgentBookings', historyAgent.token],
				['getAllBookingsByAdmin', adminToken],
			]) {
				const result = await history(
					action,
					token,
					action === 'getAllBookingsByAdmin' ? { search: { userId: historyUser.id } } : {},
				);
				expect(result.errors).toBeUndefined();
				const page = result.data![action];
				expect(page.metaCounter).toEqual([{ total: 3 }]);
				expect(page.list.map((booking) => booking._id)).toEqual(fixtures.map((fixture) => fixture.id));
				for (const [index, booking] of page.list.entries()) {
					const fixture = fixtures[index];
					expect(booking).toMatchObject({
						userId: historyUser.id,
						agentId: historyAgent.id,
						bookingStatus: fixture.status,
						paymentStatus: fixture.payment,
						unitPrice: 80,
						totalPrice: 80,
						tourData: { _id: fixture.tour.id, tourStatus: fixture.tourStatus, tourTitle: 'Booking test tour' },
					});
					const stored = await connection.collection('bookings').findOne({ _id: new Types.ObjectId(fixture.id) });
					expect(booking.selectedDate).toBe((stored?.selectedDate as Date).toISOString());
					expect(booking.selectedEndDate).toBe((stored?.selectedEndDate as Date).toISOString());
					if (fixture.status === 'COMPLETED') expect(booking.paymentReference).toBe(`PAY-HISTORY-${index}`);
					if (fixture.payment === 'REFUNDED') expect(booking.refundReference).toBe('REF-HISTORY');
					if (action !== 'getAgentBookings') expect(booking.agentData?._id).toBe(historyAgent.id);
					if (action !== 'getMyBookings') expect(booking.userData?._id).toBe(historyUser.id);
				}
			}
			for (const fixture of fixtures) {
				expect(
					(
						await graphql('query Tour($tourId: String!) { getTour(tourId: $tourId) { _id } }', {
							tourId: fixture.tour.id,
						})
					).errors?.[0].extensions?.code,
				).toBe('NOT_FOUND');
			}
		});

		it('enforces role boundaries and prevents another user or agent from seeing these bookings', async () => {
			for (const [action, tokens] of [
				['getMyBookings', [historyAgent.token, adminToken]],
				['getAgentBookings', [historyUser.token, adminToken]],
				['getAllBookingsByAdmin', [historyUser.token, historyAgent.token]],
			] as Array<[string, string[]]>) {
				for (const token of tokens)
					expect((await history(action, token)).errors?.[0].extensions?.code).toBe('FORBIDDEN');
				expect((await history(action, '')).errors?.[0].extensions?.code).toBe('UNAUTHENTICATED');
			}
			const other = await history('getMyBookings', otherUser.token);
			expect(other.errors).toBeUndefined();
			expect(
				other.data!.getMyBookings.list.some((booking) => fixtures.some((fixture) => fixture.id === booking._id)),
			).toBe(false);
			const otherAgentResult = await history('getAgentBookings', otherAgent.token, {
				search: { tourId: fixtures[0].tour.id },
			});
			expect(otherAgentResult.data!.getAgentBookings).toEqual({ list: [], metaCounter: [] });
		});

		it('filters booking and payment states and paginates without changing total counts', async () => {
			for (const [action, token] of [
				['getMyBookings', historyUser.token],
				['getAgentBookings', historyAgent.token],
				['getAllBookingsByAdmin', adminToken],
			]) {
				const search = action === 'getAllBookingsByAdmin' ? { userId: historyUser.id, agentId: historyAgent.id } : {};
				const filtered = await history(action, token, {
					search: { ...search, bookingStatus: 'COMPLETED', paymentStatus: 'REFUNDED' },
				});
				expect(filtered.data![action].list.map((booking) => booking._id)).toEqual([fixtures[1].id]);
				expect(filtered.data![action].metaCounter).toEqual([{ total: 1 }]);
				for (const page of [1, 2, 3]) {
					const result = await history(action, token, { page, limit: 2, search });
					expect(result.data![action].list.map((booking) => booking._id)).toEqual(
						fixtures.slice((page - 1) * 2, page * 2).map((fixture) => fixture.id),
					);
					expect(result.data![action].metaCounter).toEqual([{ total: 3 }]);
				}
			}
			const agentFiltered = await history('getAgentBookings', historyAgent.token, {
				search: { tourId: fixtures[1].tour.id },
			});
			expect(agentFiltered.data!.getAgentBookings.list.map((booking) => booking._id)).toEqual([fixtures[1].id]);
			const adminFiltered = await history('getAllBookingsByAdmin', adminToken, {
				search: { tourId: fixtures[1].tour.id },
			});
			expect(adminFiltered.data!.getAllBookingsByAdmin.metaCounter).toEqual([{ total: 1 }]);
		});

		it('lets an admin filter by the status of the tour, also together with the other filters', async () => {
			const find = async (search: Record<string, unknown>, input: Record<string, unknown> = {}) => {
				const result = await history('getAllBookingsByAdmin', adminToken, {
					search: { userId: historyUser.id, ...search },
					...input,
				});
				expect(result.errors).toBeUndefined();
				const { list, metaCounter } = result.data!.getAllBookingsByAdmin;
				return [list.map((booking) => booking._id), metaCounter];
			};
			const [completed, refunded, cancelled] = fixtures;
			const tourStatus = 'CANCELLED';
			expect(await find({ tourStatus })).toEqual([[refunded.id, cancelled.id], [{ total: 2 }]]);
			expect(await find({ tourStatus }, { page: 2, limit: 1 })).toEqual([[cancelled.id], [{ total: 2 }]]);
			expect(await find({ tourStatus: 'COMPLETED' })).toEqual([[completed.id], [{ total: 1 }]]);
			expect(await find({ tourStatus: 'DRAFT' })).toEqual([[], []]);
			for (const other of [
				{ bookingStatus: 'CANCELLED' },
				{ paymentStatus: 'UNPAID' },
				{ tourId: cancelled.tour.id, agentId: historyAgent.id },
			])
				expect(await find({ tourStatus, ...other })).toEqual([[cancelled.id], [{ total: 1 }]]);
			expect(await find({ tourStatus, tourId: completed.tour.id })).toEqual([[], []]);
		});

		it('refuses the tour status filter with a wrong value and for everyone else', async () => {
			for (const [action, token, tourStatus] of [
				['getAllBookingsByAdmin', adminToken, 'GONE'],
				['getMyBookings', historyUser.token, 'CANCELLED'],
				['getAgentBookings', historyAgent.token, 'CANCELLED'],
			]) {
				const refused = await history(action, token, { search: { tourStatus } }, 400);
				expect(refused.errors?.[0].extensions?.code).toBe('BAD_USER_INPUT');
			}
			for (const token of [historyUser.token, historyAgent.token]) {
				const refused = await history('getAllBookingsByAdmin', token, { search: { tourStatus: 'CANCELLED' } });
				expect(refused.errors?.[0].extensions?.code).toBe('FORBIDDEN');
			}
		});

		it('preserves bookings and counts when related tours or members are missing', async () => {
			const fixture = fixtures[0];
			const tour = await connection.collection('tours').findOne({ _id: new Types.ObjectId(fixture.tour.id) });
			const agentRecord = await connection.collection('members').findOne({ _id: new Types.ObjectId(historyAgent.id) });
			const userRecord = await connection.collection('members').findOne({ _id: new Types.ObjectId(historyUser.id) });
			try {
				await connection.collection('tours').deleteOne({ _id: tour!._id });
				await connection.collection('members').deleteOne({ _id: agentRecord!._id });
				for (const [action, token] of [
					['getMyBookings', historyUser.token],
					['getAllBookingsByAdmin', adminToken],
				]) {
					const result = await history(
						action,
						token,
						action === 'getAllBookingsByAdmin' ? { search: { userId: historyUser.id } } : {},
					);
					expect(result.errors).toBeUndefined();
					expect(result.data![action].metaCounter).toEqual([{ total: 3 }]);
					expect(result.data![action].list.find((booking) => booking._id === fixture.id)).toMatchObject({
						tourData: null,
						agentData: null,
						totalPrice: 80,
					});
				}
				await connection.collection('members').insertOne(agentRecord!);
				await connection.collection('members').deleteOne({ _id: userRecord!._id });
				const result = await history('getAgentBookings', historyAgent.token);
				expect(result.errors).toBeUndefined();
				expect(result.data!.getAgentBookings.metaCounter).toEqual([{ total: 3 }]);
				expect(result.data!.getAgentBookings.list.find((booking) => booking._id === fixture.id)).toMatchObject({
					tourData: null,
					userData: null,
					totalPrice: 80,
				});
			} finally {
				// Restore these exact disposable fixtures even on assertion failure; the suite later drops all counters.
				await connection.collection('tours').replaceOne({ _id: tour!._id }, tour!, { upsert: true });
				await connection.collection('members').replaceOne({ _id: agentRecord!._id }, agentRecord!, { upsert: true });
				await connection.collection('members').replaceOne({ _id: userRecord!._id }, userRecord!, { upsert: true });
			}
		});

		it('strips private member fields from history lookups before GraphQL serialization', async () => {
			const members = connection.collection('members');
			for (const actor of [historyUser, historyAgent]) {
				await members.updateOne(
					{ _id: new Types.ObjectId(actor.id) },
					{
						$set: {
							memberPhone: `PRIVATE-${actor.id}`,
							memberPhoneCountryCode: '+82',
							memberAddress: 'DISPOSABLE-PRIVATE-ADDRESS',
						},
					},
				);
			}
			const result = await app
				.get(BookingService)
				.getAllBookingsByAdmin({ page: 1, limit: 10, search: { userId: historyUser.id } });
			expect(result.list).toHaveLength(3);
			for (const booking of result.list) {
				for (const member of [booking.userData, booking.agentData]) {
					expect(member).toBeDefined();
					for (const field of [
						'memberPassword',
						'memberEmail',
						'memberPhone',
						'memberPhoneCountryCode',
						'memberAddress',
					])
						expect(member).not.toHaveProperty(field);
				}
			}
		});
	});

	// Writes only the status of a disposable tour, without the effects of the API.
	function setTourStatus(tour: Fixture, tourStatus: string) {
		return connection.collection('tours').updateOne({ _id: new Types.ObjectId(tour.id) }, { $set: { tourStatus } });
	}

	async function completedFixture() {
		const fixture = await paidFixture();
		await expireDates(fixture.tour, fixture.booking._id);
		expect((await bookingAction('completeBooking', fixture.booking._id, agent.token)).errors).toBeUndefined();
		return fixture;
	}

	async function paidFixture(seats = 2) {
		const tour = await createTour(seats);
		const booking = await createBooking(tour, 1);
		expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
		expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
		return { tour, booking };
	}

	function refund(bookingId: string, token = adminToken) {
		return inputAction(
			'refundBookingByAdmin',
			'BookingRefundInput',
			{ bookingId, refundReason: 'Cancelled departure refund' },
			token,
		);
	}

	function decline(bookingId: string, token = adminToken, declineReason = 'The trip took place as planned') {
		return inputAction('declineRefundByAdmin', 'BookingRefundDeclineInput', { bookingId, declineReason }, token);
	}

	function expire(bookingId: string, token = adminToken) {
		return bookingAction('expireBookingByAdmin', bookingId, token);
	}

	async function expireDates(tour: Fixture, bookingId: string) {
		// Advance only this disposable fixture; all its records and counters are dropped afterward.
		await endDepartures(tour);
		await connection
			.collection('bookings')
			.updateOne(
				{ _id: new Types.ObjectId(bookingId) },
				{ $set: { selectedDate: new Date(Date.now() - 172800000), selectedEndDate: new Date(Date.now() - 86400000) } },
			);
	}

	function adminUpdate(input: Record<string, unknown>, token = adminToken) {
		return graphql<{ updateTourByAdmin: { _id: string; tourStatus: string } }>(
			'mutation AdminUpdate($input: TourAdminUpdate!) { updateTourByAdmin(input: $input) { _id tourStatus } }',
			{ input },
			token,
		);
	}

	async function endDepartures(tour: Fixture) {
		// Only disposable records in tl_bk_e2e_* are adjusted and dropped with their counters afterward.
		await connection.collection('tours').updateOne(
			{ _id: new Types.ObjectId(tour.id) },
			{
				$set: {
					'tourAvailableDates.0.startDate': new Date(Date.now() - 172800000),
					'tourAvailableDates.0.endDate': new Date(Date.now() - 86400000),
				},
			},
		);
	}

	async function signup(nick: string, role: MemberType): Promise<Actor> {
		const result = await graphql<{ signup: { accessToken: string; member: { _id: string } } }>(
			'mutation Signup($input: MemberInput!) { signup(input: $input) { accessToken member { _id } } }',
			{
				input: {
					memberNick: nick,
					memberEmail: `${nick}@example.com`,
					memberPassword: 'TestPass123!',
					memberType: MemberType.USER,
				},
			},
		);
		if (!result.data?.signup) throw new Error(result.errors?.[0].message ?? 'Signup failed');
		const id = result.data.signup.member._id;
		if (role !== MemberType.USER) {
			// Provision elevated roles only inside this verified disposable fixture database.
			await connection.collection('members').updateOne({ _id: new Types.ObjectId(id) }, { $set: { memberType: role } });
			return { id, token: await app.get(AuthService).createToken({ _id: id, memberNick: nick, memberType: role }) };
		}
		return { id, token: result.data.signup.accessToken };
	}

	async function createTour(seats: number, status = 'ACTIVE'): Promise<Fixture> {
		const _id = new Types.ObjectId();
		const dateId = new Types.ObjectId();
		const startDate = new Date(Date.now() + 604800000);
		const endDate = new Date(Date.now() + 691200000);
		await app.get<Model<unknown>>(getModelToken('Tour')).create({
			_id,
			agentId: new Types.ObjectId(agent.id),
			tourTitle: 'Booking test tour',
			tourSlug: `booking-${_id.toHexString()}`,
			tourDescription: 'A disposable booking test tour',
			tourDestination: 'Seoul',
			tourCountry: 'South Korea',
			tourCity: 'Seoul',
			tourImages: ['test.jpg'],
			tourPrice: 100,
			tourDiscountPrice: 80,
			tourDurationDays: 1,
			tourMaxGroupSize: 5,
			tourCategory: 'CITY',
			tourDifficulty: 'EASY',
			tourStatus: status,
			tourAvailableSeats: seats,
			tourAvailableDates: [{ _id: dateId, startDate, endDate, availableSeats: seats }],
			tourItinerary: [{ day: 1, title: 'Explore', description: 'Explore Seoul' }],
		});
		return { id: _id.toHexString(), dateId: dateId.toHexString(), startDate, endDate };
	}

	async function createBooking(tour: Fixture, people: number): Promise<BookingResult> {
		const result = await inputAction(
			'createBooking',
			'BookingInput',
			{
				tourId: tour.id,
				tourDateId: tour.dateId,
				numberOfPeople: people,
			},
			user.token,
		);
		expect(result.errors).toBeUndefined();
		return result.data!.createBooking;
	}

	function bookingAction(action: string, bookingId: string, token: string) {
		return graphql<Record<string, BookingResult>>(
			`mutation Action($bookingId: String!) { ${action}(bookingId: $bookingId) { _id bookingStatus paymentStatus totalPrice } }`,
			{ bookingId },
			token,
		);
	}

	function inputAction(action: string, type: string, input: Record<string, unknown>, token: string) {
		return graphql<Record<string, BookingResult>>(
			`mutation Action($input: ${type}!) { ${action}(input: $input) { _id bookingStatus paymentStatus totalPrice } }`,
			{ input },
			token,
		);
	}

	function cancel(bookingId: string, token: string) {
		return inputAction(
			'cancelBooking',
			'BookingCancellationInput',
			{ bookingId, cancellationReason: 'Test cancellation' },
			token,
		);
	}

	function updateTour(input: Record<string, unknown>, token = agent.token) {
		return graphql<{ updateTour: { _id: string } }>(
			'mutation Update($input: TourUpdate!) { updateTour(input: $input) { _id } }',
			{ input },
			token,
		);
	}

	function storedBooking(bookingId: string) {
		return connection.collection<StoredBooking>('bookings').findOne({ _id: new Types.ObjectId(bookingId) });
	}

	async function expectSeats(tour: Fixture, seats: number, bookings: number, status: string) {
		const stored = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
		expect(stored).toMatchObject({ tourAvailableSeats: seats, tourBookingCount: bookings, tourStatus: status });
		expect(stored?.tourAvailableDates[0].availableSeats).toBe(seats);
	}

	async function graphql<T>(
		query: string,
		variables: Record<string, unknown>,
		token?: string,
		status = 200,
	): Promise<Response<T>> {
		const pending = request(app.getHttpServer())
			.post('/graphql')
			.set('Origin', 'http://localhost:3000')
			.set('X-TripLink-Auth', '1');
		if (token) pending.set('Authorization', `Bearer ${token}`);
		const response = await pending.send({ query, variables }).expect(status);
		return JSON.parse(response.text) as Response<T>;
	}
});
