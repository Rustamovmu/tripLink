import { HttpException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'crypto';
import { Model } from 'mongoose';
@Injectable()
export class AuthRateLimitService {
	constructor(
		@InjectModel('AuthRateLimit') private readonly limits: Model<{ _id: string; count: number; expiresAt: Date }>,
	) {}
	async consume(scope: string, identifier: string, maximum: number, windowMs = 60000) {
		if (!(await this.allow(scope, identifier, maximum, windowMs)))
			throw new HttpException(
				{ message: 'Too many authentication requests. Please try again later.', authCode: 'AUTH_RATE_LIMITED' },
				429,
			);
	}
	/**
	 * Counts one check of a signed-in member's current password. The limit is per session, so that someone using a
	 * stolen session cannot use it up for the owner's other sessions.
	 */
	async passwordCheck(sid: string) {
		await this.consume('password-check', sid, 10, 15 * 60000);
	}
	/** Counts one use and tells whether it is still within the limit. */
	async allow(scope: string, identifier: string, maximum: number, windowMs: number) {
		const bucket = Math.floor(Date.now() / windowMs);
		const key = createHash('sha256').update(`${scope}:${identifier}:${bucket}`).digest('hex');
		// Matching on _id alone lets MongoDB retry a concurrent first upsert instead of failing it with a duplicate key.
		const entry = await this.limits
			.findOneAndUpdate(
				{ _id: key },
				{ $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } },
				{ upsert: true, returnDocument: 'after' },
			)
			.lean()
			.exec();
		return !!entry && entry.count <= maximum;
	}
}
