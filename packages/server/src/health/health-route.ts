import { Router } from "express";
import { DEFAULT_HEALTH_CONFIG } from "../core/app-config.js";
import type {
	HealthCheckFn,
	HealthCheckResult,
	HealthOptions,
	HealthResponse,
	ReadinessCheckEntry,
	ReadinessResponse,
} from "./health-types.js";

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(() => {
			reject(new Error("Health check timed out"));
		}, timeoutMs);

		timer.unref?.();

		promise.then(
			(value) => {
				clearTimeout(timer);
				resolve(value);
			},
			(error: unknown) => {
				clearTimeout(timer);
				reject(error);
			},
		);
	});
}

async function runSingleCheck(
	check: HealthCheckFn,
	timeoutMs: number,
): Promise<ReadinessCheckEntry> {
	const start = performance.now();

	try {
		const result: HealthCheckResult = await withTimeout(
			Promise.resolve().then(check),
			timeoutMs,
		);
		const latencyMs = Math.round((performance.now() - start) * 100) / 100;

		if (typeof result === "boolean") {
			return {
				status: result ? "up" : "down",
				latencyMs,
			};
		}

		return {
			status: result.status,
			latencyMs,
			...(result.message !== undefined ? { message: result.message } : {}),
		};
	} catch {
		const latencyMs = Math.round((performance.now() - start) * 100) / 100;
		return {
			status: "down",
			latencyMs,
			message: "Dependency check failed",
		};
	}
}

export function healthRoute(options: HealthOptions = {}): Router {
	const router = Router();
	const livenessPath =
		options.livenessPath ?? DEFAULT_HEALTH_CONFIG.livenessPath;
	const readinessPath =
		options.readinessPath ?? DEFAULT_HEALTH_CONFIG.readinessPath;
	const checks = options.checks ?? {};
	const checkTimeoutMs =
		options.checkTimeoutMs ?? DEFAULT_HEALTH_CONFIG.checkTimeoutMs;

	router.get(livenessPath, (_req, res) => {
		const payload: HealthResponse = {
			status: "ok",
			timestamp: new Date().toISOString(),
			uptime: Math.floor(process.uptime()),
		};
		res.status(200).json(payload);
	});

	router.get(readinessPath, async (_req, res) => {
		const entries = await Promise.all(
			Object.entries(checks).map(async ([name, check]) => {
				const entry = await runSingleCheck(check, checkTimeoutMs);
				return [name, entry] as const;
			}),
		);

		const checkResults: Record<string, ReadinessCheckEntry> =
			Object.fromEntries(entries);
		const allHealthy = entries.every(([, entry]) => entry.status === "up");

		const payload: ReadinessResponse = {
			status: allHealthy ? "ok" : "error",
			timestamp: new Date().toISOString(),
			checks: checkResults,
		};

		res.status(allHealthy ? 200 : 503).json(payload);
	});

	return router;
}
