import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import BookingSchema from '../../schemas/Booking.model';
import MemberSchema from '../../schemas/Member.model';
import TourSchema from '../../schemas/Tour.model';
import { AuthModule } from '../auth/auth.module';
import { StatisticsResolver } from './statistics.resolver';
import { StatisticsService } from './statistics.service';

@Module({
	imports: [
		AuthModule,
		MongooseModule.forFeature([
			{ name: 'Member', schema: MemberSchema },
			{ name: 'Tour', schema: TourSchema },
			{ name: 'Booking', schema: BookingSchema },
		]),
	],
	providers: [StatisticsResolver, StatisticsService],
})
export class StatisticsModule {}
