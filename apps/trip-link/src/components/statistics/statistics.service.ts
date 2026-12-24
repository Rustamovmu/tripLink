import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Statistics } from '../../libs/dto/statistics/statistics';
import { PaymentStatus } from '../../libs/enums/booking.enum';
import { MemberStatus, MemberType } from '../../libs/enums/member.enum';
import { TourStatus } from '../../libs/enums/tour.enum';

type Group = { _id: string; count: number; amount?: number };

@Injectable()
export class StatisticsService {
	constructor(
		@InjectModel('Member') private readonly memberModel: Model<unknown>,
		@InjectModel('Tour') private readonly tourModel: Model<unknown>,
		@InjectModel('Booking') private readonly bookingModel: Model<unknown>,
	) {}

	public async getStatistics(): Promise<Statistics> {
		const [members, tours, bookings] = await Promise.all([
			this.memberModel
				.aggregate<Group>([
					{ $match: { memberStatus: { $ne: MemberStatus.DELETE } } },
					{ $group: { _id: '$memberType', count: { $sum: 1 } } },
				])
				.exec(),
			this.tourModel.aggregate<Group>([{ $group: { _id: '$tourStatus', count: { $sum: 1 } } }]).exec(),
			this.bookingModel
				.aggregate<Group>([
					{ $group: { _id: '$paymentStatus', count: { $sum: 1 }, amount: { $sum: '$totalPrice' } } },
					// Adding decimal prices leaves small errors, such as 0.30000000000000004.
					{ $set: { amount: { $round: ['$amount', 2] } } },
				])
				.exec(),
		]);
		const count = (groups: Group[], ...ids: string[]) =>
			groups.filter(({ _id }) => !ids.length || ids.includes(_id)).reduce((sum, group) => sum + group.count, 0);
		const amount = (status: PaymentStatus) => bookings.find(({ _id }) => _id === String(status))?.amount ?? 0;

		return {
			memberCount: count(members),
			userCount: count(members, MemberType.USER),
			agentCount: count(members, MemberType.AGENT),
			tourCount: count(tours),
			publicTourCount: count(tours, TourStatus.ACTIVE, TourStatus.SOLD_OUT),
			pendingTourCount: count(tours, TourStatus.PENDING),
			bookingCount: count(bookings),
			paidAmount: amount(PaymentStatus.PAID),
			refundedAmount: amount(PaymentStatus.REFUNDED),
		};
	}
}
