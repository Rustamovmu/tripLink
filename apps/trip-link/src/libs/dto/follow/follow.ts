import { Field, ObjectType } from '@nestjs/graphql';
import type { Types } from 'mongoose';
import { Member, TotalCounter } from '../member/member';

@ObjectType()
export class FollowToggleResult {
	@Field(() => Member)
	member!: Member;

	@Field(() => Boolean)
	followed!: boolean;
}

@ObjectType()
export class FollowMember {
	@Field(() => String)
	_id!: Types.ObjectId;

	@Field(() => String)
	followingId!: Types.ObjectId;

	@Field(() => String)
	followerId!: Types.ObjectId;

	@Field(() => Date)
	followedAt!: Date;

	@Field(() => Member)
	memberData!: Member;

	@Field(() => Boolean)
	isFollowing!: boolean;
}

@ObjectType()
export class FollowMembers {
	@Field(() => [FollowMember])
	list!: FollowMember[];

	@Field(() => [TotalCounter])
	metaCounter!: TotalCounter[];
}
