import { HttpException, HttpStatus } from '@nestjs/common';
import { unwrapResolverError } from '@apollo/server/errors';
import { GraphQLFormattedError } from 'graphql';
import { Message } from '../enums/common.enum';

type ErrorRecord = Record<string, unknown>;
const HTTP_ERROR_CODES: Partial<Record<number, string>> = {
	[HttpStatus.UNAUTHORIZED]: 'UNAUTHENTICATED',
	[HttpStatus.FORBIDDEN]: 'FORBIDDEN',
	[HttpStatus.TOO_MANY_REQUESTS]: 'AUTH_RATE_LIMITED',
	[HttpStatus.NOT_FOUND]: 'NOT_FOUND',
	[HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
	[HttpStatus.CONFLICT]: 'CONFLICT',
};

const isErrorRecord = (value: unknown): value is ErrorRecord => typeof value === 'object' && value !== null;

const getNestedValue = (value: unknown, path: string[]): unknown => {
	let currentValue = value;
	for (const key of path) {
		if (!isErrorRecord(currentValue)) return undefined;
		currentValue = currentValue[key];
	}
	return currentValue;
};

export const formatGraphQLError = (error: GraphQLFormattedError, originalError: unknown): GraphQLFormattedError => {
	const exception = unwrapResolverError(originalError);
	let code = error.extensions?.code ?? 'INTERNAL_SERVER_ERROR';
	let responseMessage: unknown;
	let authCode: unknown;
	if (exception instanceof HttpException) {
		code = HTTP_ERROR_CODES[exception.getStatus()] ?? code;
		const response = exception.getResponse();
		authCode = typeof response === 'object' ? getNestedValue(response, ['authCode']) : undefined;
		responseMessage = typeof response === 'string' ? response : getNestedValue(response, ['message']);
	}

	const extensionMessage =
		responseMessage ??
		getNestedValue(error.extensions, ['originalError', 'message']) ??
		getNestedValue(error.extensions, ['exception', 'response', 'message']) ??
		getNestedValue(error.extensions, ['response', 'message']) ??
		getNestedValue(error.extensions, ['originalError', 'response', 'message']);
	const message = Array.isArray(extensionMessage)
		? extensionMessage.filter((value): value is string => typeof value === 'string').join(', ')
		: extensionMessage;

	// Without exception details and stack traces. The message can still be internal: hideInternalText replaces it.
	return {
		message: typeof message === 'string' && message.length > 0 ? message : error.message,
		extensions: { code, ...(typeof authCode === 'string' ? { authCode } : {}) },
	};
};

// Unexpected errors carry internal texts, such as the address of the database. Clients get a general text instead.
export const hideInternalText = (error: GraphQLFormattedError, originalError: unknown): GraphQLFormattedError =>
	error.extensions?.code === 'INTERNAL_SERVER_ERROR' && !(unwrapResolverError(originalError) instanceof HttpException)
		? { ...error, message: Message.SOMETHING_WENT_WRONG }
		: error;
