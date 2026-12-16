import { Connection } from 'mongoose';

/** Longest time cleanup waits for background index builds; well below every suite's hook timeout. */
export const INDEX_BUILD_WAIT_MS = 10_000;

/**
 * Drops a disposable test database. Callers must verify the exact database name first.
 *
 * Waits for Mongoose's background collection/index builds, because one still running after the drop
 * recreates the database. The wait is bounded: on a stalled cluster the drop goes ahead anyway, so the
 * worst case is a leftover database rather than a failed cleanup hook in a suite whose tests passed.
 */
export async function dropTestDatabase(connection: Connection, waitMs = INDEX_BUILD_WAIT_MS): Promise<void> {
	let timer: NodeJS.Timeout | undefined;
	const builds = Promise.allSettled(Object.values(connection.models).map((model) => model.init()));
	const limit = new Promise<void>((resolve) => {
		timer = setTimeout(resolve, waitMs);
	});
	try {
		await Promise.race([builds, limit]);
	} finally {
		clearTimeout(timer);
	}
	await connection.dropDatabase();
}
