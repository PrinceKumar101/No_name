import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { DEFAULT_RATE_LIMIT_CONFIG } from "../core/app-config.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import type {
	ErrorResponseBody,
	RateLimitOptions,
} from "../types/middleware.js";

const DEFAULT_RATE_LIMIT_RESPONSE: ErrorResponseBody = {
	success: false,
	error: {
		code: ERROR_CODES.TOO_MANY_REQUESTS,
		message: "Too many requests, please try again later",
	},
};

export function createRateLimiter(
	options: RateLimitOptions = {},
): RequestHandler {
	return rateLimit({
		windowMs: DEFAULT_RATE_LIMIT_CONFIG.windowMs,
		limit: DEFAULT_RATE_LIMIT_CONFIG.limit,
		standardHeaders: "draft-8",
		legacyHeaders: false,
		message: DEFAULT_RATE_LIMIT_RESPONSE,
		...options,
	});
}
