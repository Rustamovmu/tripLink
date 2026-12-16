import { Field, Int, ObjectType } from '@nestjs/graphql';
import type { Types } from 'mongoose';
import { ReviewStatus } from '../../enums/review.enum';
import { Member, TotalCounter } from '../member/member';
import { Tour } from '../tour/tour';

@ObjectType()
export class Review {
	@Field(() => String)
	_id!: Types.ObjectId;

	@Field(() => String)
	bookingId!: Types.ObjectId;

	@Field(() => String)
	userId!: Types.ObjectId;

	@Field(() => String)
	tourId!: Types.ObjectId;

	@Field(() => String)
	agentId!: Types.ObjectId;

	@Field(() => Int)
	reviewRating!: number;

	@Field(() => String)
	reviewComment!: string;

	@Field(() => ReviewStatus)
	reviewStatus!: ReviewStatus;

	@Field(() => String, { nullable: true })
	moderationReason?: string;

	@Field(() => Date, { nullable: true })
	moderatedAt?: Date;

	@Field(() => Date, { nullable: true })
	deletedAt?: Date;

	@Field(() => Date)
	createdAt!: Date;

	@Field(() => Date)
	updatedAt!: Date;

	@Field(() => Member, { nullable: true })
	userData?: Member;

	@Field(() => Member, { nullable: true })
	agentData?: Member;

	@Field(() => Tour, { nullable: true })
	tourData?: Tour;
}

@ObjectType()
export class Reviews {
	@Field(() => [Review])
	list!: Review[];

	@Field(() => [TotalCounter])
	metaCounter!: TotalCounter[];
}
