import { HttpStatus } from '@nestjs/common';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import graphqlUploadExpressModule from 'graphql-upload/graphqlUploadExpress.js';

// graphql-upload ships JavaScript without TypeScript declarations.
const graphqlUploadExpress = graphqlUploadExpressModule as (options: {
	maxFileSize: number;
	maxFiles: number;
}) => RequestHandler;

// graphql-upload 15 (busboy 1) rejects files of maxFileSize bytes, so 15000001 keeps 15,000,000 bytes allowed.
export const UPLOAD_MAX_FILE_SIZE = 15000001;
export const UPLOAD_MAX_FILES = 10;

type ClientRequestError = Error & { status: number; expose: true };

// graphql-upload rejects malformed or oversized multipart requests with public http-errors 4xx errors.
const isClientRequestError = (error: unknown): error is ClientRequestError => {
	if (!(error instanceof Error)) return false;
	const { status, expose } = error as Error & { status?: unknown; expose?: unknown };
	return expose === true && typeof status === 'number' && status >= 400 && status < 500;
};

/**
 * GraphQL multipart middleware for /graphql. Requests the upload library rejects keep their HTTP status
 * (400 or 413) but get a GraphQL-shaped body, so clients can read errors[0].extensions.code.
 * Every other error is passed on unchanged.
 */
export const graphqlUploadMiddleware = (): RequestHandler => {
	const upload = graphqlUploadExpress({ maxFileSize: UPLOAD_MAX_FILE_SIZE, maxFiles: UPLOAD_MAX_FILES });

	return (request: Request, response: Response, next: NextFunction) => {
		void upload(request, response, (error?: unknown) => {
			if (!isClientRequestError(error)) {
				next(error);
				return;
			}

			const code = error.status === Number(HttpStatus.PAYLOAD_TOO_LARGE) ? 'PAYLOAD_TOO_LARGE' : 'BAD_REQUEST';
			response.status(error.status).json({ errors: [{ message: error.message, extensions: { code } }] });
		});
	};
};
