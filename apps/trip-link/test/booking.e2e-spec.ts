import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BookingService } from './../src/components/booking/booking.service';
import { MemberType } from './../src/libs/enums/member.enum';
import {
	Actor,
	adminToken,
	adminUpdate,
	agent,
	app,
	bookingAction,
	cancel,
	connection,
	createBooking,
	createTour,
	expectSeats,
	expire,
	expireDates,
	Fixture,
	graphql,
	inputAction,
	otherAgent,
	otherUser,
	setTourStatus,
	signup,
	storedBooking,
	StoredBooking,
	StoredTour,
	TourEligibilityModel,
	updateTour,
	useBookingApp,
	user,
} from './booking-test-support';

describe('Booking lifecycle and availability (e2e)', () => {
	useBookingApp();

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
});
