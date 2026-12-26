import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
	adminToken,
	adminUpdate,
	agent,
	app,
	bookingAction,
	BookingResult,
	cancel,
	connection,
	createBooking,
	createTour,
	expectSeats,
	Fixture,
	graphql,
	inputAction,
	refund,
	setTourStatus,
	storedBooking,
	StoredTour,
	updateTour,
	useBookingApp,
	user,
} from './booking-test-support';

describe('Bookings of cancelled tours (e2e)', () => {
	useBookingApp();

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
});
