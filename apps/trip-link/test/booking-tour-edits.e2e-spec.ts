import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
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
	Fixture,
	graphql,
	inputAction,
	otherAgent,
	setTourStatus,
	storedBooking,
	StoredBooking,
	StoredTour,
	updateTour,
	useBookingApp,
	user,
} from './booking-test-support';

describe('Bookings of tours that are edited or approved again (e2e)', () => {
	useBookingApp();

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
});
