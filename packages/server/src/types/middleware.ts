import type { CorsOptions as ExpressCorsOptions } from "cors";
import type { Request, Response } from "express";
import type { Options as ExpressRateLimitOptions } from "express-rate-limit";

export interface Logger {
	debug?(message: string, meta?: Record<string, unknown>): void;
	info(message: string, meta?: Record<string, unknown>): void;
	warn(message: string, meta?: Record<string, unknown>): void;
	error(message: string, meta?: Record<string, unknown>): void;
}

export type CorsOptions = ExpressCorsOptions;

export type RateLimitOptions = Partial<ExpressRateLimitOptions>;

export interface RequestLoggerOptions {
	logger?: Logger;
	skip?: (req: Request, res: Response) => boolean;
}

export interface ErrorHandlerOptions {
	logger?: Logger;
	includeStack?: boolean;
}

export interface ErrorResponseBody {
	success: false;
	error: {
		code: string;
		message: string;
		details?: unknown;
		stack?: string;
	};
}
