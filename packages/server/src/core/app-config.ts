import type { Logger } from "../types/middleware.js";

export const DEFAULT_SERVER_CONFIG = {
	host: "0.0.0.0",
	port: 3000,
	shutdownTimeoutMs: 10_000,
	signals: ["SIGTERM", "SIGINT"] as NodeJS.Signals[],
} as const;

export const DEFAULT_RATE_LIMIT_CONFIG = {
	windowMs: 15 * 60 * 1000,
	limit: 100,
} as const;

export const DEFAULT_HEALTH_CONFIG = {
	basePath: "",
	livenessPath: "/health",
	readinessPath: "/ready",
	checkTimeoutMs: 5_000,
} as const;

export function createDefaultLogger(): Logger {
	const write = (
		level: "debug" | "info" | "warn" | "error",
		message: string,
		meta?: Record<string, unknown>,
	): void => {
		const entry = {
			level,
			message,
			timestamp: new Date().toISOString(),
			...(meta ? meta : {}),
		};
		const line = JSON.stringify(entry);
		if (level === "error") {
			console.error(line);
		} else if (level === "warn") {
			console.warn(line);
		} else {
			console.log(line);
		}
	};

	return {
		debug: (message, meta) => write("debug", message, meta),
		info: (message, meta) => write("info", message, meta),
		warn: (message, meta) => write("warn", message, meta),
		error: (message, meta) => write("error", message, meta),
	};
}
