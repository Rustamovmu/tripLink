import { UseGuards } from '@nestjs/common';
import { Query, Resolver } from '@nestjs/graphql';
import { Statistics } from '../../libs/dto/statistics/statistics';
import { MemberType } from '../../libs/enums/member.enum';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { StatisticsService } from './statistics.service';

@Resolver()
export class StatisticsResolver {
	constructor(private readonly statisticsService: StatisticsService) {}

	@Roles(MemberType.ADMIN)
	@UseGuards(RolesGuard)
	@Query(() => Statistics)
	public getStatisticsByAdmin(): Promise<Statistics> {
		return this.statisticsService.getStatistics();
	}
}
