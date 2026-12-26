import './auth-test-support';
import { listenOnLoopback } from './test-server';
import { dropTestDatabase, INDEX_SETUP_TIMEOUT_MS, waitForIndexes } from './test-database';
import { request as httpRequest, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Test } from '@nestjs/testing';
import { INestApplication, Logger } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { MemberService } from './../src/components/member/member.service';
import { TourService } from './../src/components/tour/tour.service';

jest.setTimeout(60000);

describe('AppController (isolated e2e)', () => {
	let app: INestApplication;
	let connection: Connection;
	const originalMongo = process.env.MONGO_DEV;
	const database = `tl_app_e2e_${new Types.ObjectId().toHexString()}`;
	const assertDatabase = () => {
		if (connection.name !== database || !/^tl_app_e2e_[a-f0-9]{24}$/.test(database))
			throw new Error('Unexpected smoke-test database');
	};

	beforeAll(async () => {
		if (process.env.NODE_ENV === 'production') throw new Error('Smoke tests cannot run in production');
		if (!originalMongo) throw new Error('MONGO_DEV is required');
		const uri = new URL(originalMongo);
		uri.pathname = `/${database}`;
		process.env.MONGO_DEV = uri.toString();
		const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
		app = moduleFixture.createNestApplication();
		connection = app.get<Connection>(getConnectionToken());
		assertDatabase();
		await app.init();
		await listenOnLoopback(app);
		await waitForIndexes(connection);
	}, INDEX_SETUP_TIMEOUT_MS);
	afterEach(() => jest.restoreAllMocks());

	it('serves the TripLink welcome response', async () => {
		await request(app.getHttpServer()).get('/').expect(200).expect('Welcome to the Trip Link API!');
	});

	it('shows the text of an unexpected error only in the log', async () => {
		const text = 'getaddrinfo ENOTFOUND db.example.com';
		const log = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		jest.spyOn(app.get(TourService), 'getTours').mockRejectedValueOnce(new Error(text));

		await request(app.getHttpServer())
			.post('/graphql')
			.send({ query: '{ getTours(input: { page: 1, limit: 1, search: {} }) { metaCounter { total } } }' })
			.expect(200, {
				data: null,
				errors: [{ message: 'Something went wrong!', extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
			});
		expect(log).toHaveBeenCalledWith(`INTERNAL_SERVER_ERROR: ${text}`);
	});

	describe('when the client leaves before the answer', () => {
		let error: jest.SpyInstance;
		beforeEach(() => {
			error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		});

		it('completes the started action and logs no error', async () => {
			const server = app.getHttpServer() as Server;
			const members = app.get(MemberService);
			const signup = members.signup.bind(members) as MemberService['signup'];
			let start!: () => void;
			let leave!: () => void;
			const started = new Promise<void>((resolve) => (start = resolve));
			const left = new Promise<void>((resolve) => (leave = resolve));
			const action = jest.spyOn(members, 'signup').mockImplementation(async (...values) => {
				start();
				await left;
				return signup(...values);
			});
			server.once('request', (_request, response: ServerResponse) => response.once('close', leave));

			const client = httpRequest({
				host: '127.0.0.1',
				port: (server.address() as AddressInfo).port,
				path: '/graphql',
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000', 'X-TripLink-Auth': '1' },
			});
			client.on('error', () => undefined);
			client.end(
				JSON.stringify({
					query: 'mutation Signup($input: MemberInput!) { signup(input: $input) { member { _id } } }',
					variables: { input: { memberNick: 'left-early', memberPassword: 'correct-horse-battery' } },
				}),
			);
			await started;
			client.destroy();
			await left;
			await action.mock.results[0].value;

			expect(await connection.collection('members').countDocuments({ memberNick: 'left-early' })).toBe(1);
			expect(error.mock.calls).toEqual([]);
		});

		it('still logs the errors of other requests', async () => {
			await request(app.getHttpServer()).post('/graphql').send({ query: '{ getCurrentMember { _id } }' }).expect(200);

			expect(error).toHaveBeenCalledWith('UNAUTHENTICATED: You are not authenticated, please login first!');
		});
	});

	afterAll(async () => {
		try {
			if (connection) {
				assertDatabase();
				await dropTestDatabase(connection);
			}
		} finally {
			try {
				if (app) await app.close();
			} finally {
				if (originalMongo === undefined) delete process.env.MONGO_DEV;
				else process.env.MONGO_DEV = originalMongo;
			}
		}
	});
});
