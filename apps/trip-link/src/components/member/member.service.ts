import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	InternalServerErrorException,
	NotFoundException,
	UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, isValidObjectId, Model, PipelineStage, Types } from 'mongoose';
import { AuthPayload, Member, Members } from '../../libs/dto/member/member';
import { Tour } from '../../libs/dto/tour/tour';
import { AgentsInquiry, LoginInput, MemberInput, MembersInquiry } from '../../libs/dto/member/member.input';
import { MemberAdminUpdate, MemberUpdate } from '../../libs/dto/member/member.update';
import { Direction, Message } from '../../libs/enums/common.enum';
import { LikeGroup } from '../../libs/enums/like.enum';
import { MemberAuthType, MemberStatus, MemberType } from '../../libs/enums/member.enum';
import { ReviewStatus } from '../../libs/enums/review.enum';
import { TourStatus } from '../../libs/enums/tour.enum';
import { ViewGroup } from '../../libs/enums/view.enum';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service';
import { SessionMetadata } from '../auth/auth-session.service';
import { AuthService } from '../auth/auth.service';
import { normalizeUsername, validateNewPassword, usernameCollation } from '../auth/account-policy';
import { LikeService, LikeToggleInput } from '../like/like.service';
import { ViewService } from '../view/view.service';
import { SocketGateway } from '../../socket/socket.gateway';

type MemberRecord = Member & {
	memberAuthType: MemberAuthType;
	memberEmail?: string;
	memberPhone?: string;
	memberAddress?: string;
	memberPassword: string;
	authVersion?: number;
};

type FollowRecord = {
	followingId: Types.ObjectId;
	followerId: Types.ObjectId;
};

type AgentReviewRecord = {
	agentId: Types.ObjectId;
	reviewStatus: ReviewStatus;
	reviewRating: number;
};

type AgentTourRecord = {
	agentId: Types.ObjectId;
	tourStatus: TourStatus;
};

type AgentRatingStats = {
	_id: null;
	averageRating: number;
	reviewCount: number;
};

type MemberUpdateFields = Partial<
	Pick<
		MemberRecord,
		| 'memberNick'
		| 'memberFullname'
		| 'memberImage'
		| 'memberCountry'
		| 'memberDesc'
		| 'memberFavoriteDestinations'
		| 'memberPassword'
	>
>;

type MemberAdminUpdateFields = Partial<
	Pick<
		MemberRecord,
		| 'memberType'
		| 'memberStatus'
		| 'memberNick'
		| 'memberFullname'
		| 'memberImage'
		| 'memberCountry'
		| 'memberDesc'
		| 'memberFavoriteDestinations'
	>
> & { deletedAt?: Date };

@Injectable()
export class MemberService {
	constructor(
		@InjectModel('Member') private readonly memberModel: Model<MemberRecord>,
		@InjectModel('Follow') private readonly followModel: Model<FollowRecord>,
		@InjectModel('Review') private readonly reviewModel: Model<AgentReviewRecord>,
		@InjectModel('Tour') private readonly tourModel: Model<AgentTourRecord>,
		private readonly authService: AuthService,
		private readonly likeService: LikeService,
		private readonly viewService: ViewService,
		private readonly limits: AuthRateLimitService,
		private readonly chat: SocketGateway,
	) {}

	public async signup(
		input: MemberInput,
		metadata: SessionMetadata = {},
	): Promise<AuthPayload & { refreshToken: string; refreshExpiresAt: Date }> {
		const memberEmail = input.memberEmail?.trim().toLowerCase();
		const memberPhone = input.memberPhone?.trim();
		const memberAuthType = input.memberAuthType ?? MemberAuthType.EMAIL;
		const memberType = input.memberType ?? MemberType.USER;

		this.validateSignupContact(memberAuthType);
		const memberNick = normalizeUsername(input.memberNick);
		validateNewPassword(input.memberPassword);
		if (memberType !== MemberType.USER) {
			throw new BadRequestException(Message.NOT_ALLOWED_REQUEST);
		}

		const memberPassword = await this.authService.hashPassword(input.memberPassword);

		try {
			const createdMember = await this.memberModel.create({
				...input,
				memberNick,
				memberEmail,
				memberPhone,
				memberAuthType,
				memberType,
				memberPassword,
			});

			const session = await this.authService.issueSession(
				{
					_id: this.toObjectIdString(createdMember._id),
					memberType: createdMember.memberType,
					memberNick: createdMember.memberNick,
					authVersion: createdMember.authVersion ?? 0,
				},
				metadata,
			);
			return {
				...session,
				member: this.toPublicMember(createdMember.toObject()),
			};
		} catch (error: unknown) {
			if (this.isDuplicateKeyError(error)) {
				throw new ConflictException(Message.USED_MEMBER_NICK_EMAIL_OR_PHONE);
			}

			if (error instanceof Error && error.name === 'ValidationError') {
				throw new BadRequestException(Message.BAD_REQUEST);
			}

			throw new InternalServerErrorException(Message.CREATE_FAILED);
		}
	}

	public async login(
		input: LoginInput,
		metadata: SessionMetadata = {},
	): Promise<AuthPayload & { refreshToken: string; refreshExpiresAt: Date }> {
		const member = await this.memberModel
			.findOne(
				input.memberNick.includes('@')
					? { memberEmail: input.memberNick.trim().toLowerCase() }
					: { memberNick: input.memberNick.trim() },
			)
			.collation(usernameCollation)
			.select('+memberPassword +authVersion')
			.exec();

		if (!member || member.memberStatus === MemberStatus.DELETE || !member.memberPassword) {
			await this.authService.verifyAbsentCredential(input.memberPassword);
			throw new UnauthorizedException(Message.INVALID_CREDENTIALS);
		}

		const passwordMatches = await this.authService.comparePasswords(input.memberPassword, member.memberPassword);
		if (!passwordMatches) throw new UnauthorizedException(Message.INVALID_CREDENTIALS);
		if (member.memberStatus !== MemberStatus.ACTIVE) throw new ForbiddenException(Message.ACCOUNT_UNAVAILABLE);
		if (this.authService.needsRehash(member.memberPassword)) {
			const upgraded = await this.authService.hashPassword(input.memberPassword);
			await this.memberModel
				.updateOne({ _id: member._id, memberPassword: member.memberPassword }, { $set: { memberPassword: upgraded } })
				.exec();
		}

		await this.memberModel
			.updateOne({ _id: member._id }, { $set: { lastLoginAt: new Date() } }, { timestamps: false })
			.exec();

		const session = await this.authService.issueSession(
			{
				_id: this.toObjectIdString(member._id),
				memberType: member.memberType,
				memberNick: member.memberNick,
				authVersion: member.authVersion ?? 0,
			},
			metadata,
		);

		return {
			...session,
			member: this.toPublicMember(member.toObject()),
		};
	}

	public async updateMember(memberId: string, input: MemberUpdate, sid: string): Promise<AuthPayload> {
		const { passwordChange } = input;
		const update: MemberUpdateFields = {};

		if (input.memberNick !== undefined) update.memberNick = await this.updatedNick(memberId, input.memberNick);
		if (input.memberFullname !== undefined) update.memberFullname = input.memberFullname.trim();
		if (input.memberImage !== undefined) update.memberImage = input.memberImage.trim();
		if (input.memberCountry !== undefined) update.memberCountry = input.memberCountry.trim();
		if (input.memberDesc !== undefined) update.memberDesc = input.memberDesc.trim();
		if (input.memberFavoriteDestinations !== undefined) {
			update.memberFavoriteDestinations = input.memberFavoriteDestinations.map((destination) => destination.trim());
		}

		let currentPasswordHash: string | undefined;
		if (passwordChange) {
			const member = await this.memberModel
				.findOne({ _id: memberId, memberStatus: MemberStatus.ACTIVE })
				.select('+memberPassword +authVersion')
				.exec();

			if (!member) throw new ForbiddenException(Message.ACCOUNT_UNAVAILABLE);
			if (!member.memberPassword) throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);

			currentPasswordHash = member.memberPassword;
			await this.limits.passwordCheck(sid);
			const currentPasswordMatches = await this.authService.comparePasswords(
				passwordChange.currentPassword,
				currentPasswordHash,
			);
			if (!currentPasswordMatches) throw new BadRequestException(Message.INCORRECT_CURRENT_PASSWORD);

			const reusesCurrentPassword = await this.authService.comparePasswords(
				passwordChange.newPassword,
				currentPasswordHash,
			);
			if (reusesCurrentPassword) throw new BadRequestException(Message.NEW_PASSWORD_MUST_DIFFER);

			validateNewPassword(passwordChange.newPassword);
			update.memberPassword = await this.authService.hashPassword(passwordChange.newPassword);
		}

		if (Object.keys(update).length === 0) throw new BadRequestException(Message.NO_UPDATE_FIELDS);

		try {
			const search: Record<string, unknown> = { _id: memberId, memberStatus: MemberStatus.ACTIVE };
			if (currentPasswordHash) search.memberPassword = currentPasswordHash;

			const updatedMember = await this.memberModel
				.findOneAndUpdate(
					search,
					{ $set: update, ...(passwordChange ? { $inc: { authVersion: 1 } } : {}) },
					{ returnDocument: 'after', runValidators: true },
				)
				.select('+authVersion')
				.exec();

			if (!updatedMember) throw new ForbiddenException(Message.ACCOUNT_UNAVAILABLE);

			const accessToken = await this.authService.createToken(
				{
					_id: this.toObjectIdString(updatedMember._id),
					memberType: updatedMember.memberType,
					memberNick: updatedMember.memberNick,
				},
				sid,
			);
			if (passwordChange) {
				await this.authService.retainSessionVersion(sid, memberId, updatedMember.authVersion ?? 0);
				await this.authService.revokeOtherSessions(memberId, sid);
			}

			return {
				accessToken,
				member: this.toPublicMember(updatedMember.toObject()),
			};
		} catch (error: unknown) {
			if (error instanceof ForbiddenException) throw error;
			if (this.isDuplicateKeyError(error)) {
				throw new ConflictException(Message.USED_MEMBER_NICK_EMAIL_OR_PHONE);
			}
			if (error instanceof Error && error.name === 'ValidationError') {
				throw new BadRequestException(Message.BAD_REQUEST);
			}

			throw new InternalServerErrorException(Message.UPDATE_FAILED);
		}
	}

	public async getMember(memberId: string, viewerId: string | null = null): Promise<Member> {
		if (!isValidObjectId(memberId) || (viewerId !== null && !isValidObjectId(viewerId))) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		const member = await this.memberModel.findOne({ _id: memberId, memberStatus: MemberStatus.ACTIVE }).exec();
		if (!member) throw new NotFoundException(Message.NO_DATA_FOUND);

		const publicMember = this.toPublicMember(member.toObject());
		publicMember.isFollowing = await this.isMemberFollowed(viewerId, memberId);
		return publicMember;
	}

	public async getMemberProfile(memberId: string, viewerId: string | null = null): Promise<Member> {
		const member = await this.getMember(memberId, viewerId);
		if (member.memberType === MemberType.ADMIN) throw new NotFoundException(Message.NO_DATA_FOUND);
		// Own visits are not counted: memberViews feeds the agent ranking score.
		if (viewerId && viewerId.toLowerCase() !== memberId.toLowerCase())
			member.memberViews = await this.recordMemberView(viewerId, memberId);
		if (member.memberType !== MemberType.AGENT) {
			return { ...member, recentTours: [] };
		}

		const agentObjectId = new Types.ObjectId(memberId);
		const publicStatuses = [TourStatus.ACTIVE, TourStatus.SOLD_OUT];
		const [recentTours, agentTourCount, ratingStats] = await Promise.all([
			this.tourModel
				.find({ agentId: agentObjectId, tourStatus: { $in: publicStatuses } })
				.sort({ createdAt: -1 })
				.limit(6)
				.lean<Tour[]>()
				.exec(),
			this.tourModel.countDocuments({ agentId: agentObjectId, tourStatus: { $in: publicStatuses } }).exec(),
			this.reviewModel
				.aggregate<AgentRatingStats>([
					{ $match: { agentId: agentObjectId, reviewStatus: ReviewStatus.ACTIVE } },
					{
						$lookup: {
							from: 'tours',
							let: { reviewTourId: '$tourId', reviewAgentId: '$agentId' },
							pipeline: [
								{
									$match: {
										$expr: {
											$and: [
												{ $eq: ['$_id', '$$reviewTourId'] },
												{ $eq: ['$agentId', '$$reviewAgentId'] },
												{ $in: ['$tourStatus', publicStatuses] },
											],
										},
									},
								},
								{ $project: { _id: 1 } },
							],
							as: 'publicTour',
						},
					},
					{ $match: { 'publicTour.0': { $exists: true } } },
					{ $group: { _id: null, averageRating: { $avg: '$reviewRating' }, reviewCount: { $sum: 1 } } },
				])
				.exec(),
		]);

		const rating = ratingStats[0];
		return {
			...member,
			agentAverageRating: rating ? Number(rating.averageRating.toFixed(2)) : 0,
			agentReviewCount: rating?.reviewCount ?? 0,
			agentTourCount,
			recentTours,
		};
	}

	private async recordMemberView(viewerId: string, memberId: string): Promise<number> {
		const target = { _id: memberId, memberStatus: MemberStatus.ACTIVE, memberType: { $ne: MemberType.ADMIN } };
		for (let attempt = 0; attempt < 4; attempt++) {
			const session = await this.memberModel.db.startSession();
			try {
				return await session.withTransaction(async () => {
					if (!(await this.memberModel.exists(target).session(session)))
						throw new NotFoundException(Message.NO_DATA_FOUND);
					await this.viewService.recordView(
						{ memberId: viewerId, viewRefId: memberId, viewGroup: ViewGroup.MEMBER },
						session,
					);
					const memberViews = await this.viewService.countTargetViews(memberId, ViewGroup.MEMBER, session);
					const updated = await this.memberModel
						.updateOne(target, { $set: { memberViews } }, { session, timestamps: false })
						.exec();
					if (!updated.matchedCount) throw new ConflictException(Message.UPDATE_FAILED);
					return memberViews;
				});
			} catch (error: unknown) {
				// Simultaneous first visits by one viewer can meet the unique view index; retry and find the record.
				if (this.isDuplicateKeyError(error) && attempt < 3) continue;
				if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
				throw new InternalServerErrorException(Message.UPDATE_FAILED);
			} finally {
				await session.endSession();
			}
		}
		throw new InternalServerErrorException(Message.UPDATE_FAILED);
	}

	public async increaseMemberTourCount(memberId: string): Promise<void> {
		if (!isValidObjectId(memberId)) throw new BadRequestException(Message.BAD_REQUEST);

		const result = await this.memberModel
			.updateOne(
				{ _id: memberId, memberType: MemberType.AGENT, memberStatus: MemberStatus.ACTIVE },
				{ $inc: { memberTours: 1 } },
			)
			.exec();

		if (result.matchedCount === 0) throw new ForbiddenException(Message.ACCOUNT_UNAVAILABLE);
	}

	public async increaseMemberBookingCount(memberId: string, session: ClientSession): Promise<void> {
		if (!isValidObjectId(memberId)) throw new BadRequestException(Message.BAD_REQUEST);
		if (!session.inTransaction()) throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);

		const result = await this.memberModel
			.updateOne(
				{ _id: memberId, memberType: MemberType.USER, memberStatus: MemberStatus.ACTIVE },
				{ $inc: { memberBookings: 1 } },
				{ session },
			)
			.exec();

		if (result.matchedCount === 0) throw new ForbiddenException(Message.ACCOUNT_UNAVAILABLE);
	}

	public async increaseMemberReviewCount(memberId: string, session: ClientSession): Promise<void> {
		if (!isValidObjectId(memberId)) throw new BadRequestException(Message.BAD_REQUEST);
		if (!session.inTransaction()) throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);

		const result = await this.memberModel
			.updateOne(
				{ _id: memberId, memberType: MemberType.USER, memberStatus: MemberStatus.ACTIVE },
				{ $inc: { memberReviews: 1 } },
				{ session },
			)
			.exec();

		if (result.matchedCount === 0) throw new ForbiddenException(Message.ACCOUNT_UNAVAILABLE);
	}

	public async decreaseMemberReviewCount(memberId: string, session: ClientSession): Promise<void> {
		if (!isValidObjectId(memberId)) throw new BadRequestException(Message.BAD_REQUEST);
		if (!session.inTransaction()) throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);

		const result = await this.memberModel
			.updateOne(
				{
					_id: memberId,
					memberType: MemberType.USER,
					memberStatus: MemberStatus.ACTIVE,
					memberReviews: { $gte: 1 },
				},
				{ $inc: { memberReviews: -1 } },
				{ session },
			)
			.exec();

		if (result.matchedCount === 0) throw new ConflictException(Message.UPDATE_FAILED);
	}

	public async adjustMemberFollowCounts(
		followerId: string,
		followingId: string,
		modifier: 1 | -1,
		session: ClientSession,
	): Promise<Member> {
		if (!isValidObjectId(followerId) || !isValidObjectId(followingId)) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}
		if (!session.inTransaction()) throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);

		const allowedMemberTypes = [MemberType.USER, MemberType.AGENT];
		const followerMatch: Record<string, unknown> = {
			_id: followerId,
			memberType: { $in: allowedMemberTypes },
			memberStatus: MemberStatus.ACTIVE,
		};
		const followingMatch: Record<string, unknown> = {
			_id: followingId,
			memberType: { $in: allowedMemberTypes },
			memberStatus: MemberStatus.ACTIVE,
		};
		if (modifier === -1) {
			followerMatch.memberFollowings = { $gte: 1 };
			followingMatch.memberFollowers = { $gte: 1 };
		}

		const follower = await this.memberModel
			.findOneAndUpdate(
				followerMatch,
				{ $inc: { memberFollowings: modifier } },
				{ returnDocument: 'after', session, timestamps: false },
			)
			.exec();
		if (!follower) throw new ForbiddenException(Message.ACCOUNT_UNAVAILABLE);

		const following = await this.memberModel
			.findOneAndUpdate(
				followingMatch,
				{ $inc: { memberFollowers: modifier } },
				{ returnDocument: 'after', session, timestamps: false },
			)
			.exec();
		if (!following) throw new NotFoundException(Message.NO_DATA_FOUND);

		return this.toPublicMember(following.toObject());
	}

	public async adjustMemberReviewCountForModeration(
		memberId: string,
		modifier: 1 | -1,
		session: ClientSession,
	): Promise<void> {
		if (!isValidObjectId(memberId)) throw new BadRequestException(Message.BAD_REQUEST);
		if (!session.inTransaction()) throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);

		// Reviews remain moderatable after their author changes role or account status.
		const match: Record<string, unknown> = { _id: memberId };
		if (modifier === -1) match.memberReviews = { $gte: 1 };

		const result = await this.memberModel.updateOne(match, { $inc: { memberReviews: modifier } }, { session }).exec();
		if (result.matchedCount === 0) throw new ConflictException(Message.UPDATE_FAILED);
	}

	public async getAgents(input: AgentsInquiry, viewerId: string | null = null): Promise<Members> {
		if (viewerId !== null && !isValidObjectId(viewerId)) throw new BadRequestException(Message.BAD_REQUEST);

		const match: Record<string, unknown> = {
			memberType: MemberType.AGENT,
			memberStatus: MemberStatus.ACTIVE,
		};
		const text = input.search.text?.trim();
		if (text) {
			const searchExpression = new RegExp(this.escapeRegExp(text), 'i');
			match.$or = [{ memberNick: searchExpression }, { memberFullname: searchExpression }];
		}

		const sortField = input.sort ?? 'createdAt';
		const sortDirection = input.direction ?? Direction.DESC;
		const skip = (input.page - 1) * input.limit;
		const viewerStateStages = this.memberFollowStateStages(viewerId);

		const [result] = await this.memberModel
			.aggregate<Members>([
				{ $match: match },
				{ $addFields: { agentRank: { $ifNull: ['$agentRank', 0] } } },
				{ $sort: { [sortField]: sortDirection, _id: sortDirection } },
				{
					$facet: {
						list: [
							{ $skip: skip },
							{ $limit: input.limit },
							{
								$project: {
									_id: 1,
									memberType: 1,
									memberStatus: 1,
									memberNick: 1,
									memberFullname: 1,
									memberImage: 1,
									memberCountry: 1,
									memberDesc: 1,
									memberFavoriteDestinations: 1,
									memberTours: 1,
									memberReviews: 1,
									memberFollowers: 1,
									memberFollowings: 1,
									memberLikes: 1,
									memberViews: 1,
									agentRank: 1,
									memberComments: 1,
									createdAt: 1,
									updatedAt: 1,
								},
							},
							...viewerStateStages,
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();

		return result ?? { list: [], metaCounter: [] };
	}

	private memberFollowStateStages(viewerId: string | null): PipelineStage.FacetPipelineStage[] {
		if (!viewerId) return [{ $set: { isFollowing: false } }];

		return [
			{
				$lookup: {
					from: 'follows',
					let: { targetId: '$_id' },
					pipeline: [
						{
							$match: {
								$expr: {
									$and: [
										{ $eq: ['$followerId', new Types.ObjectId(viewerId)] },
										{ $eq: ['$followingId', '$$targetId'] },
									],
								},
							},
						},
						{ $limit: 1 },
					],
					as: 'viewerFollow',
				},
			},
			{ $set: { isFollowing: { $gt: [{ $size: '$viewerFollow' }, 0] } } },
			{ $unset: 'viewerFollow' },
		];
	}

	private async isMemberFollowed(viewerId: string | null, memberId: string): Promise<boolean> {
		if (!viewerId || viewerId.toLowerCase() === memberId.toLowerCase()) return false;

		const follow = await this.followModel.exists({
			followerId: new Types.ObjectId(viewerId),
			followingId: new Types.ObjectId(memberId),
		});
		return follow !== null;
	}

	public async getAllMembersByAdmin(input: MembersInquiry): Promise<Members> {
		const match: Record<string, unknown> = {};
		if (input.search.memberType) match.memberType = input.search.memberType;
		if (input.search.memberStatus) match.memberStatus = input.search.memberStatus;

		const text = input.search.text?.trim();
		if (text) {
			const searchExpression = new RegExp(this.escapeRegExp(text), 'i');
			match.$or = [{ memberNick: searchExpression }, { memberFullname: searchExpression }];
		}

		const sortField = input.sort ?? 'createdAt';
		const sortDirection = input.direction ?? Direction.DESC;
		const skip = (input.page - 1) * input.limit;

		const [result] = await this.memberModel
			.aggregate<Members>([
				{ $match: match },
				{ $addFields: { agentRank: { $ifNull: ['$agentRank', 0] } } },
				{ $sort: { [sortField]: sortDirection, _id: sortDirection } },
				{
					$facet: {
						list: [
							{ $skip: skip },
							{ $limit: input.limit },
							{
								$project: {
									_id: 1,
									memberType: 1,
									memberStatus: 1,
									memberNick: 1,
									memberFullname: 1,
									memberImage: 1,
									memberCountry: 1,
									memberDesc: 1,
									memberFavoriteDestinations: 1,
									memberTours: 1,
									memberReviews: 1,
									memberFollowers: 1,
									memberFollowings: 1,
									memberLikes: 1,
									memberViews: 1,
									agentRank: 1,
									memberComments: 1,
									createdAt: 1,
									updatedAt: 1,
								},
							},
						],
						metaCounter: [{ $count: 'total' }],
					},
				},
			])
			.exec();

		return result ?? { list: [], metaCounter: [] };
	}

	public async updateMemberByAdmin(adminId: string, input: MemberAdminUpdate): Promise<Member> {
		if (!isValidObjectId(input.memberId)) throw new BadRequestException(Message.BAD_REQUEST);
		if (Object.values(input).some((value) => value === null)) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}

		if (input.memberId.toLowerCase() === adminId.toLowerCase()) {
			const changesOwnRole = input.memberType !== undefined && input.memberType !== MemberType.ADMIN;
			const disablesOwnAccount = input.memberStatus !== undefined && input.memberStatus !== MemberStatus.ACTIVE;

			if (changesOwnRole || disablesOwnAccount) {
				throw new ForbiddenException(Message.NOT_ALLOWED_REQUEST);
			}
		}

		const update: MemberAdminUpdateFields = {};
		if (input.memberType !== undefined) update.memberType = input.memberType;
		if (input.memberStatus !== undefined) update.memberStatus = input.memberStatus;
		if (input.memberNick !== undefined) update.memberNick = await this.updatedNick(input.memberId, input.memberNick);
		if (input.memberFullname !== undefined) update.memberFullname = input.memberFullname.trim();
		if (input.memberImage !== undefined) update.memberImage = input.memberImage.trim();
		if (input.memberCountry !== undefined) update.memberCountry = input.memberCountry.trim();
		if (input.memberDesc !== undefined) update.memberDesc = input.memberDesc.trim();
		if (input.memberFavoriteDestinations !== undefined) {
			update.memberFavoriteDestinations = input.memberFavoriteDestinations.map((destination) => destination.trim());
		}

		if (Object.keys(update).length === 0) throw new BadRequestException(Message.NO_UPDATE_FIELDS);

		const updateOperation: {
			$set: MemberAdminUpdateFields;
			$unset?: { deletedAt: 1 };
		} = { $set: update };

		if (input.memberStatus === MemberStatus.DELETE) {
			update.deletedAt = new Date();
		} else if (input.memberStatus !== undefined) {
			updateOperation.$unset = { deletedAt: 1 };
		}

		// Part of the update itself, so that another admin cannot change the member between a check and the save.
		const expected: Pick<MemberAdminUpdateFields, 'memberType' | 'memberStatus'> = {};
		if (input.expectedMemberType !== undefined) expected.memberType = input.expectedMemberType;
		if (input.expectedMemberStatus !== undefined) expected.memberStatus = input.expectedMemberStatus;

		try {
			const updatedMember = await this.memberModel
				.findOneAndUpdate({ _id: input.memberId, ...expected }, updateOperation, {
					returnDocument: 'after',
					runValidators: true,
				})
				.exec();

			if (!updatedMember) {
				if (await this.memberModel.exists({ _id: input.memberId })) {
					throw new ConflictException(Message.MEMBER_CHANGED);
				}
				throw new NotFoundException(Message.NO_DATA_FOUND);
			}
			if (input.memberType !== undefined || input.memberStatus !== undefined)
				this.chat.recheckMember(String(updatedMember._id));
			return this.toPublicMember(updatedMember.toObject());
		} catch (error: unknown) {
			if (error instanceof NotFoundException || error instanceof ConflictException) throw error;
			if (this.isDuplicateKeyError(error)) {
				throw new ConflictException(Message.USED_MEMBER_NICK_EMAIL_OR_PHONE);
			}
			if (error instanceof Error && (error.name === 'ValidationError' || error.name === 'CastError')) {
				throw new BadRequestException(Message.BAD_REQUEST);
			}

			throw new InternalServerErrorException(Message.UPDATE_FAILED);
		}
	}

	public async likeTargetMember(memberId: string, likeRefId: string): Promise<Member> {
		if (!isValidObjectId(memberId) || !isValidObjectId(likeRefId)) {
			throw new BadRequestException(Message.BAD_REQUEST);
		}
		if (memberId.toLowerCase() === likeRefId.toLowerCase()) {
			throw new BadRequestException(Message.NOT_ALLOWED_REQUEST);
		}

		const likeInput: LikeToggleInput = {
			memberId,
			likeRefId,
			likeGroup: LikeGroup.MEMBER,
		};
		const session = await this.memberModel.db.startSession();

		try {
			const updatedMember = await session.withTransaction(async (): Promise<Member> => {
				const actorExists = await this.memberModel
					.exists({ _id: memberId, memberStatus: MemberStatus.ACTIVE })
					.session(session);
				const targetExists = await this.memberModel
					.exists({ _id: likeRefId, memberStatus: MemberStatus.ACTIVE })
					.session(session);

				if (!actorExists) throw new ForbiddenException(Message.ACCOUNT_UNAVAILABLE);
				if (!targetExists) throw new NotFoundException(Message.NO_DATA_FOUND);

				await this.likeService.toggleLike(likeInput, session);
				const memberLikes = await this.likeService.countTargetLikes(
					{ likeRefId, likeGroup: LikeGroup.MEMBER },
					session,
				);

				const targetMember = await this.memberModel
					.findOneAndUpdate(
						{ _id: likeRefId, memberStatus: MemberStatus.ACTIVE },
						{ $set: { memberLikes } },
						{ returnDocument: 'after', session, timestamps: false },
					)
					.exec();

				if (!targetMember) throw new InternalServerErrorException(Message.UPDATE_FAILED);
				return this.toPublicMember(targetMember.toObject());
			});

			if (!updatedMember) throw new InternalServerErrorException(Message.UPDATE_FAILED);
			return updatedMember;
		} catch (error: unknown) {
			if (
				error instanceof BadRequestException ||
				error instanceof ForbiddenException ||
				error instanceof NotFoundException ||
				error instanceof InternalServerErrorException
			) {
				throw error;
			}
			if (this.isDuplicateKeyError(error)) throw new ConflictException(Message.SOMETHING_WENT_WRONG);
			if (error instanceof Error && (error.name === 'ValidationError' || error.name === 'CastError')) {
				throw new BadRequestException(Message.BAD_REQUEST);
			}

			throw new InternalServerErrorException(Message.UPDATE_FAILED);
		} finally {
			await session.endSession();
		}
	}

	private async updatedNick(memberId: string, value: string) {
		const current = await this.memberModel.findById(memberId).select('memberNick').lean().exec();
		return current?.memberNick === value ? value : normalizeUsername(value);
	}

	private validateSignupContact(authType: MemberAuthType): void {
		if (authType === MemberAuthType.TELEGRAM) {
			throw new BadRequestException(Message.UNSUPPORTED_AUTH_TYPE);
		}
	}

	private isDuplicateKeyError(error: unknown): boolean {
		return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
	}

	private escapeRegExp(value: string): string {
		return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	private toObjectIdString(value: unknown): string {
		if (typeof value === 'string') return value;

		if (typeof value === 'object' && value !== null && 'toHexString' in value) {
			const toHexString = value.toHexString;
			if (typeof toHexString === 'function') return toHexString.call(value) as string;
		}

		throw new InternalServerErrorException(Message.SOMETHING_WENT_WRONG);
	}

	private toPublicMember(member: MemberRecord): Member {
		return {
			_id: member._id,
			memberType: member.memberType,
			memberStatus: member.memberStatus,
			memberNick: member.memberNick,
			memberFullname: member.memberFullname,
			memberImage: member.memberImage,
			memberCountry: member.memberCountry,
			memberDesc: member.memberDesc,
			memberFavoriteDestinations: member.memberFavoriteDestinations,
			memberTours: member.memberTours,
			memberReviews: member.memberReviews,
			memberFollowers: member.memberFollowers,
			memberFollowings: member.memberFollowings,
			memberLikes: member.memberLikes,
			memberViews: member.memberViews,
			agentRank: member.agentRank ?? 0,
			memberComments: member.memberComments,
			createdAt: member.createdAt,
			updatedAt: member.updatedAt,
		};
	}
}
