import { INestApplication } from '@nestjs/common';

/**
 * Starts the test app on a free 127.0.0.1 port before supertest sends requests to it.
 *
 * Otherwise supertest listens on a random port on all interfaces for each request and then sends the request to
 * 127.0.0.1. If another local program (such as an editor or agent helper) already holds that port on 127.0.0.1,
 * its more specific binding receives the request instead of the app. A 127.0.0.1 binding cannot take such a port.
 */
export async function listenOnLoopback(app: INestApplication): Promise<void> {
	await app.listen(0, '127.0.0.1');
}
