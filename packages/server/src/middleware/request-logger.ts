import type { RequestHandler } from "express";
import { createDefaultLogger } from "../core/app-config.js";
import type { RequestLoggerOptions } from "../types/middleware.js";

export function createRequestLogger(
	options: RequestLoggerOptions = {},
): RequestHandler {
	const logger = options.logger ?? createDefaultLogger();
	const skip = options.skip;

	return (req, res, next) => {
		const startTime = process.hrtime.bigint();

		res.on("finish", () => {
			if (skip?.(req, res)) {
				return;
			}

			const durationMs =
				Number(process.hrtime.bigint() - startTime) / 1_000_000;
			const meta = {
				method: req.method,
				path: req.originalUrl || req.url,
				statusCode: res.statusCode,
				durationMs: Math.round(durationMs * 100) / 100,
			};

			if (res.statusCode >= 500) {
				logger.error("HTTP request failed", meta);
			} else if (res.statusCode >= 400) {
				logger.warn("HTTP request completed with client error", meta);
			} else {
				logger.info("HTTP request completed", meta);
			}
		});

		next();
	};
}
