import { randomUUID } from 'node:crypto';

export function generateRefundReference(): string {
	return `REF-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`.toUpperCase();
}
