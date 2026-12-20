import { ERROR_CODES, type ErrorCode } from "./error-codes.js";

export interface AppErrorOptions {
	statusCode?: number;
	code?: ErrorCode | string;
	details?: unknown;
	isOperational?: boolean;
	cause?: unknown;
}

export class AppError extends Error {
	public readonly statusCode: number;
	public readonly code: ErrorCode | string;
	public readonly details?: unknown;
	public readonly isOperational: boolean;

	constructor(message: string, options: AppErrorOptions = {}) {
		super(
			message,
			options.cause !== undefined ? { cause: options.cause } : undefined,
		);
		this.name = new.target.name;
		this.statusCode = options.statusCode ?? 500;
		this.code = options.code ?? ERROR_CODES.INTERNAL_ERROR;
		this.details = options.details;
		this.isOperational = options.isOperational ?? true;

		if (Error.captureStackTrace) {
			Error.captureStackTrace(this, new.target);
		}
	}
}
