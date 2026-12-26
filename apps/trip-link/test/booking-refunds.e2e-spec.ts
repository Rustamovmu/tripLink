import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
	adminToken,
	adminUpdate,
	agent,
	app,
	bookingAction,
	completedFixture,
	connection,
	createBooking,
	createTour,
	decline,
	endDepartures,
	expectSeats,
	expireDates,
	Fixture,
	graphql,
	otherAgent,
	otherUser,
	paidFixture,
	refund,
	Response,
	setTourStatus,
	storedBooking,
	StoredBooking,
	StoredTour,
	TourEligibilityModel,
	updateTour,
	useBookingApp,
	user,
} from './booking-test-support';

describe('Completed bookings and refunds (e2e)', () => {
	useBookingApp();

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
});
