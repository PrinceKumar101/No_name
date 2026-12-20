import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { createDefaultLogger } from "../core/app-config.js";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import type {
	ErrorHandlerOptions,
	ErrorResponseBody,
} from "../types/middleware.js";

function isMalformedJsonError(
	err: unknown,
): err is SyntaxError & { status: number } {
	return (
		err instanceof SyntaxError &&
		"status" in err &&
		(err as { status?: unknown }).status === 400 &&
		"body" in err
	);
}

export function createErrorHandler(
	options: ErrorHandlerOptions = {},
): ErrorRequestHandler {
	const logger = options.logger ?? createDefaultLogger();
	const includeStack = options.includeStack ?? false;

	return (err: unknown, req, res, next) => {
		if (res.headersSent) {
			next(err);
			return;
		}

		const requestMeta = {
			method: req.method,
			path: req.originalUrl || req.url,
		};

		if (err instanceof AppError) {
			const body: ErrorResponseBody = {
				success: false,
				error: {
					code: err.code,
					message: err.message,
					...(err.details !== undefined ? { details: err.details } : {}),
					...(includeStack && err.stack ? { stack: err.stack } : {}),
				},
			};

			if (err.statusCode >= 500 || !err.isOperational) {
				logger.error(err.message, {
					...requestMeta,
					code: err.code,
					statusCode: err.statusCode,
					stack: err.stack,
				});
			}

			res.status(err.statusCode).json(body);
			return;
		}

		if (err instanceof ZodError) {
			const details = err.issues.map((issue) => ({
				path: issue.path.map(String).join("."),
				message: issue.message,
				code: issue.code,
			}));

			const body: ErrorResponseBody = {
				success: false,
				error: {
					code: ERROR_CODES.VALIDATION_ERROR,
					message: "Request validation failed",
					details,
					...(includeStack && err.stack ? { stack: err.stack } : {}),
				},
			};

			res.status(400).json(body);
			return;
		}

		if (isMalformedJsonError(err)) {
			const body: ErrorResponseBody = {
				success: false,
				error: {
					code: ERROR_CODES.BAD_REQUEST,
					message: "Invalid JSON payload",
					...(includeStack && err.stack ? { stack: err.stack } : {}),
				},
			};

			res.status(400).json(body);
			return;
		}

		const unexpected = err instanceof Error ? err : new Error("Unknown error");
		logger.error("Unhandled internal error", {
			...requestMeta,
			name: unexpected.name,
			message: unexpected.message,
			stack: unexpected.stack,
		});

		const body: ErrorResponseBody = {
			success: false,
			error: {
				code: ERROR_CODES.INTERNAL_ERROR,
				message: includeStack
					? unexpected.message
					: "An unexpected error occurred",
				...(includeStack && unexpected.stack
					? { stack: unexpected.stack }
					: {}),
			},
		};

		res.status(500).json(body);
	};
}

export const errorHandler: ErrorRequestHandler = createErrorHandler();
