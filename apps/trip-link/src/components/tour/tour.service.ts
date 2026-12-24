import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	InternalServerErrorException,
	NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, isValidObjectId, Model, PipelineStage, QueryOptions, Types, UpdateQuery } from 'mongoose';
import {
	AgentToursInquiry,
	AllToursInquiry,
	FavoriteToursInquiry,
	TourDateInput,
	TourInput,
	ToursInquiry,
	VisitedToursInquiry,
} from '../../libs/dto/tour/tour.input';
import { FavoriteToggleResult, Tour, TourDate, Tours } from '../../libs/dto/tour/tour';
import { TourAdminUpdate, TourUpdate } from '../../libs/dto/tour/tour.update';
import { Direction, Message } from '../../libs/enums/common.enum';
import { BookingStatus, PaymentStatus } from '../../libs/enums/booking.enum';
import { MemberType } from '../../libs/enums/member.enum';
import { TourStatus } from '../../libs/enums/tour.enum';
import { ViewGroup } from '../../libs/enums/view.enum';
import { ApprovedVersion, approvedVersionOf } from '../../libs/utils/approved-tour';
import { generateRefundReference } from '../../libs/utils/refund-reference';
import { FavoriteService } from '../favorite/favorite.service';
import { MemberService } from '../member/member.service';
import { ViewService } from '../view/view.service';

type TourDocumentShape = Tour & { __v?: number; approvedVersion?: ApprovedVersion };
type TourBookingRecord = {
	_id: Types.ObjectId;
	tourId: Types.ObjectId;
	tourDateId: Types.ObjectId;
	numberOfPeople: number;
	selectedDate: Date;
	bookingStatus: BookingStatus;
	paymentStatus: PaymentStatus;
};
const PUBLIC_TOUR_STATUSES = [TourStatus.ACTIVE, TourStatus.SOLD_OUT];

@Injectable()
export class TourService {
	constructor(
		@InjectModel('Tour') private readonly tourModel: Model<TourDocumentShape>,
		@InjectModel('Booking') private readonly bookingModel: Model<TourBookingRecord>,
		private readonly favoriteService: FavoriteService,
		private readonly memberService: MemberService,
		private readonly viewService: ViewService,
	) {}

	public async createTour(agentId: string, input: TourInput): Promise<Tour> {
		if (!isValidObjectId(agentId) || Object.values(input).some((value) => value === null)) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		this.validateTourBusinessRules(input);
		const _id = new Types.ObjectId();
		const tourSlug = `${this.slugify(input.tourTitle)}-${_id.toHexString().slice(-8)}`;
		const createdTour = new this.tourModel({
			...this.normalizeTourInput(input),
			_id,
			tourSlug,
			tourStatus: TourStatus.DRAFT,
			agentId: new Types.ObjectId(agentId),
		});

		try {
			await createdTour.save();
			await this.memberService.increaseMemberTourCount(agentId);
			return createdTour.toObject();
		} catch (error: unknown) {
			if (!createdTour.isNew) await this.tourModel.deleteOne({ _id: createdTour._id }).exec();
			if (error instanceof BadRequestException || error instanceof ForbiddenException) throw error;
			if (this.isDuplicateKeyError(error)) throw new ConflictException(Message.CREATE_FAILED);
			if (this.isMongooseInputError(error)) throw new BadRequestException(Message.BAD_REQUEST);
			throw new InternalServerErrorException(Message.CREATE_FAILED);
		}
	}

	public async getTour(tourId: string, viewerId: string | null = null): Promise<Tour> {
		if (!isValidObjectId(tourId)) throw new BadRequestException(Message.BAD_REQUEST);

		const [tour] = await this.tourModel
			.aggregate<Tour>([
				{
					$match: {
						_id: new Types.ObjectId(tourId),
						tourStatus: { $in: PUBLIC_TOUR_STATUSES },
					},
				},
				{ $addFields: { tourRank: { $ifNull: ['$tourRank', 0] } } },
				this.agentLookup(),
				{ $unwind: { path: '$agentData', preserveNullAndEmptyArrays: true } },
			])
			.exec();

		if (!tour) throw new NotFoundException(Message.NO_DATA_FOUND);
		if (viewerId) tour.tourViewCount = await this.recordTourView(viewerId, tourId);
		return tour;
	}

	private recordTourView(viewerId: string, tourId: string): Promise<number> {
		return this.withInteractionTransaction(async (session) => {
			const exists = await this.tourModel
				.exists({ _id: tourId, tourStatus: { $in: PUBLIC_TOUR_STATUSES } })
				.session(session);
			if (!exists) throw new NotFoundException(Message.NO_DATA_FOUND);
			await this.viewService.recordView({ memberId: viewerId, viewRefId: tourId, viewGroup: ViewGroup.TOUR }, session);
			const tourViewCount = await this.viewService.countTargetViews(tourId, ViewGroup.TOUR, session);
			const updatedTour = await this.tourModel
				.findOneAndUpdate(
					{ _id: tourId, tourStatus: { $in: PUBLIC_TOUR_STATUSES } },
					{ $set: { tourViewCount }, $inc: { __v: 1 } },
					{ returnDocument: 'after', session, timestamps: false },
				)
				.lean<Tour>()
				.exec();
			if (!updatedTour) throw new ConflictException(Message.UPDATE_FAILED);
			return updatedTour.tourViewCount;
		});
	}

	public async updateTour(agentId: string, input: TourUpdate): Promise<Tour> {
		if (!isValidObjectId(agentId) || !isValidObjectId(input.tourId)) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}
		if (Object.values(input).some((value) => value === null)) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		const agent = await this.memberService.getMember(agentId);
		if (agent.memberType !== MemberType.AGENT) throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);

		const existingTour = await this.tourModel.findOne({ _id: input.tourId, agentId }).lean().exec();
		if (!existingTour) throw new NotFoundException(Message.NO_DATA_FOUND);
		if ([TourStatus.COMPLETED, TourStatus.CANCELLED].includes(existingTour.tourStatus)) {
			throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);
		}

		// Transformed DTOs include omitted class fields with undefined values. Only supplied fields are changes.
		const requestedFields: Partial<Omit<TourUpdate, 'tourId'>> = Object.fromEntries(
			Object.entries(input).filter(([field, value]) => field !== 'tourId' && value !== undefined),
		);
		if (Object.keys(requestedFields).length === 0) throw new BadRequestException(Message.NO_UPDATE_FIELDS);
		// An admin approved this content. New content needs a new approval, so it can only come with a resubmission.
		if (
			PUBLIC_TOUR_STATUSES.includes(existingTour.tourStatus) &&
			requestedFields.tourStatus !== TourStatus.PENDING &&
			Object.keys(requestedFields).some((field) => field !== 'tourStatus')
		) {
			throw new ForbiddenException(Message.TOUR_PUBLISHED);
		}
		const changesAvailability =
			requestedFields.tourAvailableDates !== undefined || requestedFields.tourAvailableSeats !== undefined;
		if (changesAvailability && ![TourStatus.DRAFT, TourStatus.PENDING].includes(existingTour.tourStatus)) {
			throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);
		}
		this.validateAgentStatusTransition(existingTour.tourStatus, requestedFields.tourStatus);

		const update: Partial<Omit<TourUpdate, 'tourId'>> & { tourFeatured?: boolean } =
			this.normalizeTourUpdate(requestedFields);
		if (update.tourAvailableDates) {
			update.tourAvailableDates = this.keepDepartureIds(update.tourAvailableDates, existingTour.tourAvailableDates);
		}
		if (update.tourStatus === TourStatus.CANCELLED) update.tourFeatured = false;
		const mergedTour = { ...existingTour, ...update } as TourInput & { tourStatus: TourStatus };
		const requirePublishable = [TourStatus.PENDING, TourStatus.ACTIVE, TourStatus.SOLD_OUT].includes(
			mergedTour.tourStatus,
		);
		this.validateTourBusinessRules(mergedTour, requirePublishable);
		if (existingTour.tourStatus === TourStatus.ACTIVE && update.tourStatus === TourStatus.PENDING) {
			return this.resubmitTour(agentId, input.tourId, update);
		}
		if (update.tourStatus === TourStatus.CANCELLED) {
			return this.cancelTour({ _id: input.tourId, agentId, tourStatus: existingTour.tourStatus }, update);
		}

		try {
			const updatedTour = await this.tourModel
				.findOneAndUpdate(
					{ _id: input.tourId, agentId, tourStatus: existingTour.tourStatus },
					{ $set: update },
					{ returnDocument: 'after', runValidators: true },
				)
				.lean<Tour>()
				.exec();

			if (!updatedTour) throw new ConflictException(Message.UPDATE_FAILED);
			return updatedTour;
		} catch (error: unknown) {
			this.rethrowUpdateError(error);
		}
	}

	private async resubmitTour(
		agentId: string,
		tourId: string,
		update: Partial<Omit<TourUpdate, 'tourId'>>,
	): Promise<Tour> {
		const session = await this.tourModel.db.startSession();
		try {
			const result = await session.withTransaction(async (): Promise<Tour> => {
				const confirmedBooking = await this.bookingModel
					.exists({ tourId: new Types.ObjectId(tourId), bookingStatus: BookingStatus.CONFIRMED })
					.session(session)
					.exec();
				if (confirmedBooking) {
					throw new ConflictException('Cannot resubmit a tour with confirmed bookings.');
				}

				const active = { _id: tourId, agentId, tourStatus: TourStatus.ACTIVE };
				const approvedTour = await this.tourModel.findOne(active).session(session).lean<Tour>().exec();
				if (!approvedTour) throw new ConflictException(Message.UPDATE_FAILED);
				// Travelers with a booking or review keep seeing this version until an admin approves the new one.
				const approvedVersion = approvedVersionOf(approvedTour);

				// Booking confirmation also writes this tour, preventing both operations from committing together.
				const updatedTour = await this.tourModel
					.findOneAndUpdate(
						active,
						{ $set: { ...update, tourStatus: TourStatus.PENDING, tourFeatured: false, approvedVersion } },
						{ returnDocument: 'after', runValidators: true, session },
					)
					.lean<Tour>()
					.exec();
				if (!updatedTour) throw new ConflictException(Message.UPDATE_FAILED);
				return updatedTour;
			});
			if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);
			return result;
		} catch (error: unknown) {
			this.rethrowUpdateError(error);
		} finally {
			await session.endSession();
		}
	}

	private async cancelTour(
		current: { _id: string; agentId: string; tourStatus: TourStatus },
		update: Partial<Omit<TourUpdate, 'tourId'>>,
	): Promise<Tour> {
		const session = await this.tourModel.db.startSession();
		try {
			const result = await session.withTransaction(async (): Promise<Tour> => {
				const tour = await this.tourModel.findOne(current).session(session).lean<Tour>().exec();
				if (!tour) throw new ConflictException(Message.UPDATE_FAILED);
				const released = await this.closeOpenBookings(tour, session);
				const updatedTour = await this.tourModel
					.findOneAndUpdate(
						current,
						{ $set: update, ...released.update },
						{ returnDocument: 'after', runValidators: true, session, ...released.options },
					)
					.lean<Tour>()
					.exec();
				if (!updatedTour) throw new ConflictException(Message.UPDATE_FAILED);
				return updatedTour;
			});
			if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);
			return result;
		} catch (error: unknown) {
			this.rethrowUpdateError(error);
		} finally {
			await session.endSession();
		}
	}

	// A cancelled tour never takes place, so its open bookings end with it. Paid trips that have begun need a decision of
	// an admin. Returns the seats of the confirmed bookings, for the update that cancels the tour.
	private async closeOpenBookings(
		tour: Tour,
		session: ClientSession,
	): Promise<{ update?: UpdateQuery<TourDocumentShape>; options?: QueryOptions<TourDocumentShape> }> {
		const now = new Date();
		const bookings = await this.bookingModel
			.find({
				tourId: tour._id,
				bookingStatus: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
				$or: [
					{ paymentStatus: PaymentStatus.UNPAID },
					{ paymentStatus: PaymentStatus.PAID, selectedDate: { $gt: now } },
				],
			})
			.session(session)
			.lean<TourBookingRecord[]>()
			.exec();
		if (bookings.length === 0) return {};

		await this.bookingModel.bulkWrite(
			bookings.map(({ _id, paymentStatus }) => ({
				updateOne: {
					filter: { _id },
					update: {
						$set: {
							bookingStatus: BookingStatus.CANCELLED,
							cancelledAt: now,
							...(paymentStatus === PaymentStatus.PAID
								? {
										paymentStatus: PaymentStatus.REFUNDED,
										refundReference: generateRefundReference(),
										refundReason: Message.TOUR_CANCELLED,
										refundedAt: now,
									}
								: { cancellationReason: Message.TOUR_CANCELLED }),
						},
					},
				},
			})),
			{ session },
		);

		const confirmed = bookings.filter((booking) => booking.bookingStatus === BookingStatus.CONFIRMED);
		if (confirmed.length === 0) return {};
		const seats = new Map<string, number>();
		for (const { tourDateId, numberOfPeople } of confirmed) {
			const dateId = tourDateId.toHexString();
			seats.set(dateId, (seats.get(dateId) ?? 0) + numberOfPeople);
		}
		const departures = [...seats];
		return {
			update: {
				$inc: {
					tourBookingCount: -confirmed.length,
					tourAvailableSeats: departures.reduce((total, [, people]) => total + people, 0),
					...Object.fromEntries(
						departures.map(([, people], index) => [`tourAvailableDates.$[date${index}].availableSeats`, people]),
					),
				},
			},
			options: {
				arrayFilters: departures.map(([dateId], index) => ({ [`date${index}._id`]: new Types.ObjectId(dateId) })),
			},
		};
	}

	public async getTours(input: ToursInquiry): Promise<Tours> {
		const match: Record<string, unknown> = { tourStatus: { $in: PUBLIC_TOUR_STATUSES } };
		this.shapePublicTourMatch(match, input);

		return this.aggregateTours(match, input.page, input.limit, input.sort, input.direction);
	}

	public async getAgentTours(agentId: string, input: AgentToursInquiry): Promise<Tours> {
		if (!isValidObjectId(agentId)) throw new BadRequestException(Message.BAD_REQUEST);

		const agent = await this.memberService.getMember(agentId);
		if (agent.memberType !== MemberType.AGENT) throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);

		const match: Record<string, unknown> = { agentId: new Types.ObjectId(agentId) };
		if (input.search.tourStatus) match.tourStatus = input.search.tourStatus;
		if (input.search.text?.trim()) match.$text = { $search: input.search.text.trim() };

		return this.aggregateTours(match, input.page, input.limit, input.sort, input.direction);
	}

	public async getAllToursByAdmin(input: AllToursInquiry): Promise<Tours> {
		const match: Record<string, unknown> = {};
		if (input.search.tourStatus) match.tourStatus = input.search.tourStatus;
		if (input.search.categories?.length) match.tourCategory = { $in: input.search.categories };
		if (input.search.agentId) match.agentId = new Types.ObjectId(input.search.agentId);
		if (input.search.featured !== undefined) match.tourFeatured = input.search.featured;
		if (input.search.text?.trim()) match.$text = { $search: input.search.text.trim() };

		return this.aggregateTours(match, input.page, input.limit, input.sort, input.direction);
	}

	public async updateTourByAdmin(input: TourAdminUpdate): Promise<Tour> {
		if (!isValidObjectId(input.tourId) || Object.values(input).some((value) => value === null)) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		// Transformed DTOs include omitted class fields with undefined values.
		// Only supplied fields may override the stored tour during partial updates.
		const update: Partial<Omit<TourAdminUpdate, 'tourId' | 'expectedUpdatedAt'>> = {};
		if (input.tourStatus !== undefined) update.tourStatus = input.tourStatus;
		if (input.tourFeatured !== undefined) update.tourFeatured = input.tourFeatured;
		if (Object.keys(update).length === 0) throw new BadRequestException(Message.NO_UPDATE_FIELDS);

		const session = await this.tourModel.db.startSession();
		try {
			const result = await session.withTransaction(async (): Promise<Tour> => {
				const existingTour = await this.tourModel.findById(input.tourId).session(session).lean().exec();
				if (!existingTour) throw new NotFoundException(Message.NO_DATA_FOUND);
				// If the tour changes between this check and the save, the transaction starts again and checks the new version.
				if (input.expectedUpdatedAt !== undefined && +existingTour.updatedAt !== +input.expectedUpdatedAt) {
					throw new ConflictException(Message.TOUR_CHANGED);
				}
				this.validateAdminStatusTransition(existingTour.tourStatus, update.tourStatus);
				if (update.tourStatus && update.tourStatus !== TourStatus.ACTIVE) update.tourFeatured = false;

				const mergedTour = { ...existingTour, ...update } as TourInput & {
					tourStatus: TourStatus;
					tourFeatured: boolean;
				};
				if (mergedTour.tourStatus === TourStatus.ACTIVE) {
					this.validateTourBusinessRules(mergedTour, true);
					if (mergedTour.tourAvailableSeats < 1) throw new BadRequestException(Message.BAD_REQUEST);
				}
				if (mergedTour.tourStatus === TourStatus.SOLD_OUT && mergedTour.tourAvailableSeats !== 0) {
					throw new BadRequestException(Message.BAD_REQUEST);
				}
				if (mergedTour.tourFeatured && mergedTour.tourStatus !== TourStatus.ACTIVE) {
					throw new BadRequestException(Message.NOT_ALLOWED_REQUEST);
				}

				if (update.tourStatus === TourStatus.COMPLETED && existingTour.tourStatus !== TourStatus.COMPLETED) {
					if (existingTour.tourAvailableDates.some((date) => date.endDate.getTime() > Date.now())) {
						throw new ConflictException('Cannot complete a tour before all departures have ended.');
					}
					const unsettledBooking = await this.bookingModel
						.exists({
							tourId: new Types.ObjectId(input.tourId),
							bookingStatus: { $in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
						})
						.session(session)
						.exec();
					if (unsettledBooking) throw new ConflictException('Cannot complete a tour with unsettled bookings.');
				}

				const released =
					update.tourStatus === TourStatus.CANCELLED ? await this.closeOpenBookings(existingTour, session) : {};
				// Retry validation against a fresh snapshot if a concurrent operation writes this tour.
				const updatedTour = await this.tourModel
					.findOneAndUpdate(
						{ _id: input.tourId, tourStatus: existingTour.tourStatus },
						{
							$set: update,
							...(update.tourStatus === TourStatus.ACTIVE && { $unset: { approvedVersion: 1 } }),
							...released.update,
						},
						{ returnDocument: 'after', runValidators: true, session, ...released.options },
					)
					.lean<Tour>()
					.exec();
				if (!updatedTour) throw new ConflictException(Message.UPDATE_FAILED);
				return updatedTour;
			});
			if (!result) throw new InternalServerErrorException(Message.UPDATE_FAILED);
			return result;
		} catch (error: unknown) {
			this.rethrowUpdateError(error);
		} finally {
			await session.endSession();
		}
	}

	public async toggleFavoriteTour(memberId: string, tourId: string): Promise<FavoriteToggleResult> {
		if (!isValidObjectId(memberId) || !isValidObjectId(tourId)) throw new BadRequestException(Message.BAD_REQUEST);
		const member = await this.memberService.getMember(memberId);
		if (![MemberType.USER, MemberType.AGENT].includes(member.memberType))
			throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);
		return this.withInteractionTransaction(async (session) => {
			const exists = await this.tourModel
				.exists({ _id: tourId, tourStatus: { $in: PUBLIC_TOUR_STATUSES } })
				.session(session);
			if (!exists) throw new NotFoundException(Message.NO_DATA_FOUND);
			const favorited = await this.favoriteService.toggleFavorite({ memberId, tourId }, session);
			const tourFavoriteCount = await this.favoriteService.countTourFavorites(tourId, session);
			const tour = await this.tourModel
				.findOneAndUpdate(
					{ _id: tourId, tourStatus: { $in: PUBLIC_TOUR_STATUSES } },
					{ $set: { tourFavoriteCount }, $inc: { __v: 1 } },
					{ returnDocument: 'after', session, timestamps: false },
				)
				.lean<Tour>()
				.exec();
			if (!tour) throw new ConflictException(Message.UPDATE_FAILED);
			return { tour, favorited };
		});
	}

	private async withInteractionTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
		for (let attempt = 0; attempt < 4; attempt++) {
			const session = await this.tourModel.db.startSession();
			try {
				const result = await session.withTransaction(() => work(session));
				if (result === undefined) throw new InternalServerErrorException(Message.UPDATE_FAILED);
				return result;
			} catch (error: unknown) {
				if (this.isDuplicateKeyError(error) && attempt < 3) continue;
				this.rethrowUpdateError(error);
			} finally {
				await session.endSession();
			}
		}
		throw new InternalServerErrorException(Message.UPDATE_FAILED);
	}

	public async getFavoriteTours(memberId: string, input: FavoriteToursInquiry): Promise<Tours> {
		if (!isValidObjectId(memberId)) throw new BadRequestException(Message.BAD_REQUEST);

		const member = await this.memberService.getMember(memberId);
		if (![MemberType.USER, MemberType.AGENT].includes(member.memberType))
			throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);

		return this.favoriteService.getFavoriteTours(memberId, input);
	}

	public async getVisitedTours(memberId: string, input: VisitedToursInquiry): Promise<Tours> {
		if (!isValidObjectId(memberId)) throw new BadRequestException(Message.BAD_REQUEST);

		const member = await this.memberService.getMember(memberId);
		if (![MemberType.USER, MemberType.AGENT].includes(member.memberType))
			throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);

		return this.viewService.getVisitedTours(memberId, input);
	}

	private async aggregateTours(
		match: Record<string, unknown>,
		page: number,
		limit: number,
		sort: ToursInquiry['sort'],
		direction: Direction | undefined,
	): Promise<Tours> {
		const sortField = sort === 'tourPrice' ? 'effectiveTourPrice' : (sort ?? 'createdAt');
		const sortDirection = direction ?? Direction.DESC;
		const [result] = await this.tourModel
			.aggregate<Tours>([
				{ $match: match },
				{
					$addFields: {
						effectiveTourPrice: { $ifNull: ['$tourDiscountPrice', '$tourPrice'] },
						tourRank: { $ifNull: ['$tourRank', 0] },
					},
				},
				{ $sort: { [sortField]: sortDirection, _id: sortDirection } },
				{
					$facet: {
						list: [
							{ $skip: (page - 1) * limit },
							{ $limit: limit },
							this.agentLookup(),
							{ $unwind: { path: '$agentData', preserveNullAndEmptyArrays: true } },
							{ $unset: 'effectiveTourPrice' },
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();

		return result ?? { list: [], metaCounter: [] };
	}

	private validateTourBusinessRules(input: TourInput, requirePublishable = false): void {
		if (input.tourDiscountPrice !== undefined && input.tourDiscountPrice > input.tourPrice) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		if (input.tourAvailableDates.some((date) => date.startDate >= date.endDate)) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		const totalAvailableSeats = input.tourAvailableDates.reduce((total, date) => total + date.availableSeats, 0);
		if (totalAvailableSeats !== input.tourAvailableSeats) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		const itineraryDays = new Set(input.tourItinerary.map((item) => item.day));
		if (
			itineraryDays.size !== input.tourItinerary.length ||
			input.tourItinerary.some((item) => item.day > input.tourDurationDays)
		) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		if (
			requirePublishable &&
			(!input.tourImages.length || !input.tourAvailableDates.length || !input.tourItinerary.length)
		) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}
	}

	private normalizeTourInput(input: TourInput): TourInput {
		return {
			...input,
			tourTitle: input.tourTitle.trim(),
			tourDescription: input.tourDescription.trim(),
			tourDestination: input.tourDestination.trim(),
			tourCountry: input.tourCountry.trim(),
			tourCity: input.tourCity.trim(),
			tourImages: input.tourImages.map((value) => value.trim()),
			tourLanguages: input.tourLanguages.map((value) => value.trim()),
			tourTransportation: input.tourTransportation.map((value) => value.trim()),
			tourAccommodation: input.tourAccommodation?.trim(),
			tourMeals: input.tourMeals.map((value) => value.trim()),
			tourItinerary: input.tourItinerary.map((item) => ({
				...item,
				title: item.title.trim(),
				description: item.description.trim(),
			})),
			tourIncludedServices: input.tourIncludedServices.map((value) => value.trim()),
			tourExcludedServices: input.tourExcludedServices.map((value) => value.trim()),
		};
	}

	private normalizeTourUpdate(input: Partial<Omit<TourUpdate, 'tourId'>>): Partial<Omit<TourUpdate, 'tourId'>> {
		const normalized = { ...input };
		if (input.tourTitle !== undefined) normalized.tourTitle = input.tourTitle.trim();
		if (input.tourDescription !== undefined) normalized.tourDescription = input.tourDescription.trim();
		if (input.tourDestination !== undefined) normalized.tourDestination = input.tourDestination.trim();
		if (input.tourCountry !== undefined) normalized.tourCountry = input.tourCountry.trim();
		if (input.tourCity !== undefined) normalized.tourCity = input.tourCity.trim();
		if (input.tourImages !== undefined) normalized.tourImages = input.tourImages.map((value) => value.trim());
		if (input.tourLanguages !== undefined) normalized.tourLanguages = input.tourLanguages.map((value) => value.trim());
		if (input.tourTransportation !== undefined) {
			normalized.tourTransportation = input.tourTransportation.map((value) => value.trim());
		}
		if (input.tourAccommodation !== undefined) normalized.tourAccommodation = input.tourAccommodation.trim();
		if (input.tourMeals !== undefined) normalized.tourMeals = input.tourMeals.map((value) => value.trim());
		if (input.tourItinerary !== undefined) {
			normalized.tourItinerary = input.tourItinerary.map((item) => ({
				...item,
				title: item.title.trim(),
				description: item.description.trim(),
			}));
		}
		if (input.tourIncludedServices !== undefined) {
			normalized.tourIncludedServices = input.tourIncludedServices.map((value) => value.trim());
		}
		if (input.tourExcludedServices !== undefined) {
			normalized.tourExcludedServices = input.tourExcludedServices.map((value) => value.trim());
		}
		return normalized;
	}

	// Bookings remember the ID of their departure. With the same start and end it is still the departure that was booked.
	// With other dates it is a new one, because the traveler has not agreed to them.
	private keepDepartureIds(dates: TourDateInput[], existing: TourDate[]): TourDateInput[] {
		const known = [...existing];
		return dates.map((date) => {
			const index = known.findIndex(
				({ startDate, endDate }) => +startDate === +date.startDate && +endDate === +date.endDate,
			);
			return index < 0 ? date : { ...date, _id: known.splice(index, 1)[0]._id };
		});
	}

	private validateAgentStatusTransition(currentStatus: TourStatus, requestedStatus?: TourStatus): void {
		if (!requestedStatus || requestedStatus === currentStatus) return;

		const allowedTransitions: Partial<Record<TourStatus, TourStatus[]>> = {
			[TourStatus.DRAFT]: [TourStatus.PENDING, TourStatus.CANCELLED],
			[TourStatus.PENDING]: [TourStatus.DRAFT, TourStatus.CANCELLED],
			[TourStatus.ACTIVE]: [TourStatus.PENDING, TourStatus.CANCELLED],
			[TourStatus.SOLD_OUT]: [TourStatus.CANCELLED],
		};

		if (!allowedTransitions[currentStatus]?.includes(requestedStatus)) {
			throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);
		}
	}

	private validateAdminStatusTransition(currentStatus: TourStatus, requestedStatus?: TourStatus): void {
		if (!requestedStatus || requestedStatus === currentStatus) return;

		const allowedTransitions: Partial<Record<TourStatus, TourStatus[]>> = {
			[TourStatus.DRAFT]: [TourStatus.CANCELLED],
			[TourStatus.PENDING]: [TourStatus.DRAFT, TourStatus.ACTIVE, TourStatus.CANCELLED],
			[TourStatus.ACTIVE]: [TourStatus.SOLD_OUT, TourStatus.COMPLETED, TourStatus.CANCELLED],
			[TourStatus.SOLD_OUT]: [TourStatus.ACTIVE, TourStatus.COMPLETED, TourStatus.CANCELLED],
		};

		if (!allowedTransitions[currentStatus]?.includes(requestedStatus)) {
			throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);
		}
	}

	private shapePublicTourMatch(match: Record<string, unknown>, input: ToursInquiry): void {
		const search = input.search;
		if (search.agentId) match.agentId = new Types.ObjectId(search.agentId);
		if (search.destinations?.length) match.tourDestination = { $in: search.destinations };
		if (search.countries?.length) match.tourCountry = { $in: search.countries };
		if (search.cities?.length) match.tourCity = { $in: search.cities };
		if (search.categories?.length) match.tourCategory = { $in: search.categories };
		if (search.difficulties?.length) match.tourDifficulty = { $in: search.difficulties };

		if (search.priceRange) {
			const { start, end } = search.priceRange;
			this.validateRange(start, end);
			const effectivePrice = { $ifNull: ['$tourDiscountPrice', '$tourPrice'] };
			match.$expr = {
				$and: [
					...(start != null ? [{ $gte: [effectivePrice, start] }] : []),
					...(end != null ? [{ $lte: [effectivePrice, end] }] : []),
				],
			};
		}

		if (search.durationRange) {
			const { start, end } = search.durationRange;
			this.validateRange(start, end);
			match.tourDurationDays = {
				...(start != null ? { $gte: start } : {}),
				...(end != null ? { $lte: end } : {}),
			};
		}

		if (search.availableDateRange) {
			const { start, end } = search.availableDateRange;
			this.validateRange(start?.getTime(), end?.getTime());
			const availableDateMatch: Record<string, unknown> = {
				...(end != null ? { startDate: { $lte: end } } : {}),
				...(start != null ? { endDate: { $gte: start } } : {}),
			};
			if (search.minimumAvailableSeats !== undefined) {
				availableDateMatch.availableSeats = { $gte: search.minimumAvailableSeats };
			}
			match.tourAvailableDates = { $elemMatch: availableDateMatch };
		} else if (search.minimumAvailableSeats !== undefined) {
			match.tourAvailableSeats = { $gte: search.minimumAvailableSeats };
		}

		if (search.minimumRating !== undefined) match.tourAverageRating = { $gte: search.minimumRating };
		if (search.featured !== undefined) match.tourFeatured = search.featured;
		if (search.text?.trim()) match.$text = { $search: search.text.trim() };
	}

	private validateRange(start?: number | null, end?: number | null): void {
		if ((start == null && end == null) || (start != null && end != null && start > end))
			throw new BadRequestException(Message.BAD_REQUEST);
	}

	private slugify(value: string): string {
		const slug = value
			.normalize('NFKD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 80);
		return slug || 'tour';
	}

	private agentLookup(): PipelineStage.Lookup {
		return {
			$lookup: {
				from: 'members',
				let: { agentId: '$agentId' },
				pipeline: [
					{ $match: { $expr: { $eq: ['$_id', '$$agentId'] } } },
					{
						$project: {
							memberPassword: 0,
							memberEmail: 0,
							memberPhone: 0,
							memberPhoneCountryCode: 0,
							memberAddress: 0,
						},
					},
				],
				as: 'agentData',
			},
		};
	}

	private isDuplicateKeyError(error: unknown): boolean {
		return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
	}

	private isMongooseInputError(error: unknown): boolean {
		return error instanceof Error && (error.name === 'ValidationError' || error.name === 'CastError');
	}

	private rethrowUpdateError(error: unknown): never {
		if (
			error instanceof BadRequestException ||
			error instanceof ConflictException ||
			error instanceof ForbiddenException ||
			error instanceof NotFoundException
		) {
			throw error;
		}
		if (this.isDuplicateKeyError(error)) throw new ConflictException(Message.UPDATE_FAILED);
		if (this.isMongooseInputError(error)) throw new BadRequestException(Message.BAD_REQUEST);
		throw new InternalServerErrorException(Message.UPDATE_FAILED);
	}
}
