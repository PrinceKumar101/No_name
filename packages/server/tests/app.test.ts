import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Router } from "express";
import { createApp, createRequestLogger } from "../dist/index.js";
import { createTestLogger, withTestServer } from "./helpers.js";

describe("createApp", () => {
	it("creates an app with default configuration and disables x-powered-by", async () => {
		const { logger } = createTestLogger();
		const app = createApp({ logger });

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/health`);
			assert.equal(res.status, 200);
			assert.equal(res.headers.get("x-powered-by"), null);
		});
	});

	it("parses JSON and URL-encoded bodies", async () => {
		const { logger } = createTestLogger();
		const router = Router();
		router.post("/echo", (req, res) => {
			res.json({ received: req.body });
		});

		const app = createApp({ logger, routes: router });

		await withTestServer(app, async (baseUrl) => {
			const jsonRes = await fetch(`${baseUrl}/echo`, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ hello: "world" }),
			});
			assert.equal(jsonRes.status, 200);
			assert.deepEqual(await jsonRes.json(), { received: { hello: "world" } });

			const formRes = await fetch(`${baseUrl}/echo`, {
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: "name=streamforge&env=test",
			});
			assert.equal(formRes.status, 200);
			assert.deepEqual(await formRes.json(), {
				received: { name: "streamforge", env: "test" },
			});
		});
	});

	it("returns 400 BAD_REQUEST for malformed JSON payloads", async () => {
		const { logger } = createTestLogger();
		const router = Router();
		router.post("/echo", (req, res) => res.json(req.body));

		const app = createApp({ logger, routes: router });

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/echo`, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "{invalid-json",
			});
			assert.equal(res.status, 400);
			const body = (await res.json()) as {
				success: boolean;
				error: { code: string; message: string };
			};
			assert.equal(body.success, false);
			assert.equal(body.error.code, "BAD_REQUEST");
		});
	});

	it("supports custom middleware and route mounts", async () => {
		const { logger } = createTestLogger();
		const apiRouter = Router();
		apiRouter.get("/ping", (_req, res) => {
			res.json({ pong: true, header: res.getHeader("x-custom-middleware") });
		});

		const app = createApp({
			logger,
			middleware: [
				(_req, res, next) => {
					res.setHeader("x-custom-middleware", "applied");
					next();
				},
			],
			routes: [{ path: "/api/v1", router: apiRouter }],
		});

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/api/v1/ping`);
			assert.equal(res.status, 200);
			assert.deepEqual(await res.json(), { pong: true, header: "applied" });
		});
	});

	it("logs requests with injected logger and supports skip", async () => {
		const { logger, logs } = createTestLogger();
		const router = Router();
		router.get("/logged", (_req, res) => res.json({ ok: true }));
		router.get("/silent", (_req, res) => res.json({ ok: true }));

		const app = createApp({
			logger: false,
			middleware: [
				createRequestLogger({
					logger,
					skip: (req) => req.path === "/silent",
				}),
			],
			routes: router,
		});

		await withTestServer(app, async (baseUrl) => {
			await fetch(`${baseUrl}/logged`);
			await fetch(`${baseUrl}/silent`);
		});

		assert.equal(logs.length, 1);
		assert.equal(logs[0]?.level, "info");
		assert.equal(logs[0]?.meta?.path, "/logged");
		assert.equal(logs[0]?.meta?.statusCode, 200);
	});

	it("supports configurable CORS and allows disabling it", async () => {
		const { logger } = createTestLogger();
		const enabledApp = createApp({
			logger,
			cors: { origin: "https://app.example.com" },
		});

		await withTestServer(enabledApp, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/health`, {
				headers: { origin: "https://app.example.com" },
			});
			assert.equal(res.status, 200);
			assert.equal(
				res.headers.get("access-control-allow-origin"),
				"https://app.example.com",
			);
		});

		const disabledApp = createApp({ logger, cors: false });

		await withTestServer(disabledApp, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/health`, {
				headers: { origin: "https://app.example.com" },
			});
			assert.equal(res.status, 200);
			assert.equal(res.headers.get("access-control-allow-origin"), null);
		});
	});

	it("supports optional rate limiting with standardized error response", async () => {
		const { logger } = createTestLogger();
		const router = Router();
		router.get("/limited", (_req, res) => res.json({ ok: true }));

		const app = createApp({
			logger,
			rateLimit: { windowMs: 60_000, limit: 2 },
			routes: router,
		});

		await withTestServer(app, async (baseUrl) => {
			const first = await fetch(`${baseUrl}/limited`);
			const second = await fetch(`${baseUrl}/limited`);
			const third = await fetch(`${baseUrl}/limited`);

			assert.equal(first.status, 200);
			assert.equal(second.status, 200);
			assert.equal(third.status, 429);

			const body = (await third.json()) as {
				success: boolean;
				error: { code: string; message: string };
			};
			assert.equal(body.success, false);
			assert.equal(body.error.code, "TOO_MANY_REQUESTS");
		});
	});
});
