import { Connection } from 'mongoose';

/** Longest time cleanup waits for background index builds; well below every suite's hook timeout. */
export const INDEX_BUILD_WAIT_MS = 10_000;

/** Longest time setup waits for index builds. Builds took up to 21 s when five suites started together. */
export const INDEX_SETUP_WAIT_MS = 45_000;

/** `beforeAll` limit for suites that call `waitForIndexes`. */
export const INDEX_SETUP_TIMEOUT_MS = 60_000;

/**
 * Drops a disposable test database. Callers must verify the exact database name first.
 *
 * Waits for Mongoose's background collection/index builds, because one still running after the drop
 * recreates the database. The wait is bounded: on a stalled cluster the drop goes ahead anyway, so the
 * worst case is a leftover database rather than a failed cleanup hook in a suite whose tests passed.
 */
export async function dropTestDatabase(connection: Connection, waitMs = INDEX_BUILD_WAIT_MS): Promise<void> {
	await settleIndexes(connection, waitMs);
	await connection.dropDatabase();
}

/**
 * Waits in `beforeAll` for the index builds that Mongoose starts with the app.
 *
 * Suites starting together build hundreds of indexes at once, which can stall every command on the shared test cluster
 * for several seconds. Call this in suites with short waits, and in suites that can finish before the builds do.
 */
export async function waitForIndexes(connection: Connection, waitMs = INDEX_SETUP_WAIT_MS): Promise<void> {
	await settleIndexes(connection, waitMs);
}

async function settleIndexes(connection: Connection, waitMs: number): Promise<void> {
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
}
