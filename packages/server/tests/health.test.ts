import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createApp } from "../dist/index.js";
import { createTestLogger, withTestServer } from "./helpers.js";

describe("healthRoute", () => {
	it("exposes GET /health and GET /ready with defaults", async () => {
		const { logger } = createTestLogger();
		const app = createApp({ logger });

		await withTestServer(app, async (baseUrl) => {
			const healthRes = await fetch(`${baseUrl}/health`);
			assert.equal(healthRes.status, 200);
			const health = (await healthRes.json()) as {
				status: string;
				timestamp: string;
				uptime: number;
			};
			assert.equal(health.status, "ok");
			assert.equal(typeof health.timestamp, "string");
			assert.equal(typeof health.uptime, "number");

			const readyRes = await fetch(`${baseUrl}/ready`);
			assert.equal(readyRes.status, 200);
			const ready = (await readyRes.json()) as {
				status: string;
				checks: Record<string, unknown>;
			};
			assert.equal(ready.status, "ok");
			assert.deepEqual(ready.checks, {});
		});
	});

	it("returns 200 when all dependency checks pass", async () => {
		const { logger } = createTestLogger();
		const app = createApp({
			logger,
			health: {
				checks: {
					database: async () => true,
					cache: () => ({ status: "up", message: "Connected" }),
				},
			},
		});

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/ready`);
			assert.equal(res.status, 200);
			const body = (await res.json()) as {
				status: string;
				checks: Record<
					string,
					{ status: string; latencyMs: number; message?: string }
				>;
			};
			assert.equal(body.status, "ok");
			assert.equal(body.checks.database?.status, "up");
			assert.equal(body.checks.cache?.status, "up");
			assert.equal(body.checks.cache?.message, "Connected");
		});
	});

	it("returns 503 and hides raw exception messages when a dependency check fails", async () => {
		const { logger } = createTestLogger();
		const app = createApp({
			logger,
			health: {
				checks: {
					okService: async () => true,
					failingDb: async () => {
						throw new Error("redis://:supersecret@internal-host:6379 refused");
					},
				},
			},
		});

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/ready`);
			assert.equal(res.status, 503);
			const body = (await res.json()) as {
				status: string;
				checks: Record<string, { status: string; message?: string }>;
			};
			assert.equal(body.status, "error");
			assert.equal(body.checks.okService?.status, "up");
			assert.equal(body.checks.failingDb?.status, "down");
			assert.equal(body.checks.failingDb?.message, "Dependency check failed");
		});
	});

	it("marks slow dependency checks as down when exceeding checkTimeoutMs", async () => {
		const { logger } = createTestLogger();
		const app = createApp({
			logger,
			health: {
				checkTimeoutMs: 30,
				checks: {
					slowDep: () =>
						new Promise<boolean>((resolve) => {
							const t = setTimeout(() => resolve(true), 200);
							t.unref();
						}),
				},
			},
		});

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/ready`);
			assert.equal(res.status, 503);
			const body = (await res.json()) as {
				status: string;
				checks: Record<string, { status: string }>;
			};
			assert.equal(body.status, "error");
			assert.equal(body.checks.slowDep?.status, "down");
		});
	});

	it("supports custom basePath and disabling health endpoints", async () => {
		const { logger } = createTestLogger();
		const customApp = createApp({
			logger,
			health: {
				basePath: "/internal",
				livenessPath: "/live",
				readinessPath: "/readyz",
			},
		});

		await withTestServer(customApp, async (baseUrl) => {
			assert.equal((await fetch(`${baseUrl}/internal/live`)).status, 200);
			assert.equal((await fetch(`${baseUrl}/internal/readyz`)).status, 200);
			assert.equal((await fetch(`${baseUrl}/health`)).status, 404);
		});

		const disabledApp = createApp({ logger, health: false });
		await withTestServer(disabledApp, async (baseUrl) => {
			assert.equal((await fetch(`${baseUrl}/health`)).status, 404);
		});
	});
});
