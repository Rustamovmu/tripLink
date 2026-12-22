import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RankingService } from './ranking.service';

describe('Ranking worker controls', () => {
	let service: RankingService;
	const execute = jest.fn();
	const close = jest.fn();
	let agents: object[] = [];
	const tours = { updateMany: jest.fn(() => ({ exec: execute })) };
	const members = {
		updateMany: jest.fn(() => ({ exec: jest.fn().mockResolvedValue({}) })),
		updateOne: jest.fn(() => ({ exec: jest.fn().mockResolvedValue({}) })),
		aggregate: jest.fn(() => ({
			cursor: () => ({
				async *[Symbol.asyncIterator]() {
					await Promise.resolve();
					yield* agents;
				},
				close,
			}),
		})),
	};
	const config = { get: jest.fn() };
	const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
	afterAll(() => log.mockRestore());
	beforeEach(() => {
		jest.clearAllMocks();
		agents = [];
		execute.mockResolvedValue({ matchedCount: 3 });
		config.get.mockReturnValue('true');
		service = new RankingService(
			tours as unknown as ConstructorParameters<typeof RankingService>[0],
			members as unknown as ConstructorParameters<typeof RankingService>[1],
			config as unknown as ConfigService,
		);
	});
	it('does no writes unless the flag is exactly true', async () => {
		for (const value of [undefined, 'false', 'TRUE', true]) {
			config.get.mockReturnValue(value);
			expect(await service.runRanking()).toEqual({ state: 'disabled' });
		}
		expect(tours.updateMany).not.toHaveBeenCalled();
		expect(members.updateMany).not.toHaveBeenCalled();
		expect(log).not.toHaveBeenCalled();
	});
	it('logs one summary without record details after a completed pass', async () => {
		agents = [{ _id: 'private-agent-id', publicTours: [{ total: 2 }] }];
		expect(await service.runRanking()).toEqual({ state: 'completed' });
		expect(log.mock.calls).toEqual([['{"job":"RECALCULATE_RANKINGS","state":"completed","tours":3,"agents":1}']]);
	});
	it('prevents overlapping passes and waits for shutdown', async () => {
		let release: () => void = () => undefined;
		execute.mockReturnValueOnce(
			new Promise((resolve) => {
				release = () => resolve({ matchedCount: 3 });
			}),
		);
		const running = service.runRanking();
		expect(await service.runRanking()).toEqual({ state: 'busy' });
		let stopped = false;
		const shutdown = service.onModuleDestroy().then(() => {
			stopped = true;
		});
		await Promise.resolve();
		expect(stopped).toBe(false);
		release();
		await running;
		await shutdown;
		expect(await service.runRanking()).toEqual({ state: 'stopping' });
		expect(close).toHaveBeenCalled();
	});
	it('releases the busy state after a failure so the next pass retries', async () => {
		execute.mockRejectedValueOnce(new Error('Injected failure'));
		await expect(service.runRanking()).rejects.toThrow('Injected failure');
		expect(log).not.toHaveBeenCalled();
		expect(await service.runRanking()).toEqual({ state: 'completed' });
		expect(close).toHaveBeenCalled();
	});
});
