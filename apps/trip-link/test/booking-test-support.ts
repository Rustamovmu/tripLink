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
import { MemberType } from './../src/libs/enums/member.enum';

jest.setTimeout(30000);

export type Response<T> = { data?: T | null; errors?: Array<{ message: string; extensions?: { code?: string } }> };
export type Actor = { id: string; token: string };
export type BookingResult = { _id: string; bookingStatus: string; paymentStatus: string; totalPrice: number };
export type Fixture = { id: string; dateId: string; startDate: Date; endDate: Date };
export type StoredTour = {
	_id: Types.ObjectId;
	tourAvailableSeats: number;
	tourBookingCount: number;
	tourStatus: string;
	tourFeatured: boolean;
	updatedAt: Date;
	__v?: number;
	tourAvailableDates: Array<{ _id: Types.ObjectId; availableSeats: number }>;
};
export type StoredBooking = {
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
export type TourEligibilityModel = {
	updateOne(
		filter: { _id: Types.ObjectId; tourStatus: { $in: string[] } },
		update: { $inc: { __v: number } },
		options: { session: ClientSession; timestamps: boolean },
	): ReturnType<Model<StoredTour>['updateOne']>;
};

// Every test file gets its own copy of these values, its own app and its own database.
export let app: INestApplication;
export let connection: Connection;
let originalMongoDev: string | undefined;
let testDatabase: string;
export let user: Actor;
export let otherUser: Actor;
export let agent: Actor;
export let otherAgent: Actor;
export let adminToken: string;

/** Starts the app with a disposable database before the tests of a file and removes both afterward. */
export function useBookingApp(): void {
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
}

// Writes only the status of a disposable tour, without the effects of the API.
export function setTourStatus(tour: Fixture, tourStatus: string) {
	return connection.collection('tours').updateOne({ _id: new Types.ObjectId(tour.id) }, { $set: { tourStatus } });
}

export async function completedFixture() {
	const fixture = await paidFixture();
	await expireDates(fixture.tour, fixture.booking._id);
	expect((await bookingAction('completeBooking', fixture.booking._id, agent.token)).errors).toBeUndefined();
	return fixture;
}

export async function paidFixture(seats = 2) {
	const tour = await createTour(seats);
	const booking = await createBooking(tour, 1);
	expect((await bookingAction('confirmBooking', booking._id, agent.token)).errors).toBeUndefined();
	expect((await bookingAction('payBooking', booking._id, user.token)).errors).toBeUndefined();
	return { tour, booking };
}

export function refund(bookingId: string, token = adminToken) {
	return inputAction(
		'refundBookingByAdmin',
		'BookingRefundInput',
		{ bookingId, refundReason: 'Cancelled departure refund' },
		token,
	);
}

export function decline(bookingId: string, token = adminToken, declineReason = 'The trip took place as planned') {
	return inputAction('declineRefundByAdmin', 'BookingRefundDeclineInput', { bookingId, declineReason }, token);
}

export function expire(bookingId: string, token = adminToken) {
	return bookingAction('expireBookingByAdmin', bookingId, token);
}

export async function expireDates(tour: Fixture, bookingId: string) {
	// Advance only this disposable fixture; all its records and counters are dropped afterward.
	await endDepartures(tour);
	await connection
		.collection('bookings')
		.updateOne(
			{ _id: new Types.ObjectId(bookingId) },
			{ $set: { selectedDate: new Date(Date.now() - 172800000), selectedEndDate: new Date(Date.now() - 86400000) } },
		);
}

export function adminUpdate(input: Record<string, unknown>, token = adminToken) {
	return graphql<{ updateTourByAdmin: { _id: string; tourStatus: string } }>(
		'mutation AdminUpdate($input: TourAdminUpdate!) { updateTourByAdmin(input: $input) { _id tourStatus } }',
		{ input },
		token,
	);
}

export async function endDepartures(tour: Fixture) {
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

export async function signup(nick: string, role: MemberType): Promise<Actor> {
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

export async function createTour(seats: number, status = 'ACTIVE'): Promise<Fixture> {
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

export async function createBooking(tour: Fixture, people: number): Promise<BookingResult> {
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

export function bookingAction(action: string, bookingId: string, token: string) {
	return graphql<Record<string, BookingResult>>(
		`mutation Action($bookingId: String!) { ${action}(bookingId: $bookingId) { _id bookingStatus paymentStatus totalPrice } }`,
		{ bookingId },
		token,
	);
}

export function inputAction(action: string, type: string, input: Record<string, unknown>, token: string) {
	return graphql<Record<string, BookingResult>>(
		`mutation Action($input: ${type}!) { ${action}(input: $input) { _id bookingStatus paymentStatus totalPrice } }`,
		{ input },
		token,
	);
}

export function cancel(bookingId: string, token: string) {
	return inputAction(
		'cancelBooking',
		'BookingCancellationInput',
		{ bookingId, cancellationReason: 'Test cancellation' },
		token,
	);
}

export function updateTour(input: Record<string, unknown>, token = agent.token) {
	return graphql<{ updateTour: { _id: string } }>(
		'mutation Update($input: TourUpdate!) { updateTour(input: $input) { _id } }',
		{ input },
		token,
	);
}

export function storedBooking(bookingId: string) {
	return connection.collection<StoredBooking>('bookings').findOne({ _id: new Types.ObjectId(bookingId) });
}

export async function expectSeats(tour: Fixture, seats: number, bookings: number, status: string) {
	const stored = await connection.collection<StoredTour>('tours').findOne({ _id: new Types.ObjectId(tour.id) });
	expect(stored).toMatchObject({ tourAvailableSeats: seats, tourBookingCount: bookings, tourStatus: status });
	expect(stored?.tourAvailableDates[0].availableSeats).toBe(seats);
}

export async function graphql<T>(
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
