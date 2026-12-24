import { Field, Float, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class Statistics {
	@Field(() => Int, { description: 'All accounts except deleted ones' })
	memberCount!: number;

	@Field(() => Int)
	userCount!: number;

	@Field(() => Int)
	agentCount!: number;

	@Field(() => Int, { description: 'Tours of every status' })
	tourCount!: number;

	@Field(() => Int, { description: 'Active and sold-out tours, which everyone can see' })
	publicTourCount!: number;

	@Field(() => Int, { description: 'Tours that wait for approval' })
	pendingTourCount!: number;

	@Field(() => Int, { description: 'Bookings of every status' })
	bookingCount!: number;

	@Field(() => Float, { description: 'Total price of the bookings that are paid and not refunded' })
	paidAmount!: number;

	@Field(() => Float, { description: 'Total price of the refunded bookings' })
	refundedAmount!: number;
}
