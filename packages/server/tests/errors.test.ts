import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Router } from "express";
import { z } from "zod";
import { AppError, createApp, ERROR_CODES } from "../dist/index.js";
import { createTestLogger, withTestServer } from "./helpers.js";

describe("error handling and notFound", () => {
	it("returns standardized 404 JSON for unknown routes", async () => {
		const { logger } = createTestLogger();
		const app = createApp({ logger });

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/does-not-exist`);
			assert.equal(res.status, 404);
			const body = (await res.json()) as {
				success: boolean;
				error: { code: string; message: string; stack?: string };
			};
			assert.equal(body.success, false);
			assert.equal(body.error.code, ERROR_CODES.NOT_FOUND);
			assert.match(body.error.message, /GET \/does-not-exist/);
			assert.equal(body.error.stack, undefined);
		});
	});

	it("handles AppError with status code, code, message, and details", async () => {
		const { logger } = createTestLogger();
		const router = Router();
		router.get("/conflict", () => {
			throw new AppError("Resource already exists", {
				statusCode: 409,
				code: ERROR_CODES.CONFLICT,
				details: { field: "email" },
			});
		});

		const app = createApp({ logger, routes: router });

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/conflict`);
			assert.equal(res.status, 409);
			assert.deepEqual(await res.json(), {
				success: false,
				error: {
					code: "CONFLICT",
					message: "Resource already exists",
					details: { field: "email" },
				},
			});
		});
	});

	it("handles ZodError with 400 VALIDATION_ERROR and formatted issues", async () => {
		const { logger } = createTestLogger();
		const schema = z.object({
			email: z.email(),
			age: z.number().int().min(18),
		});

		const router = Router();
		router.post("/users", (req, res) => {
			const parsed = schema.parse(req.body);
			res.json(parsed);
		});

		const app = createApp({ logger, routes: router });

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/users`, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ email: "not-an-email", age: 12 }),
			});
			assert.equal(res.status, 400);
			const body = (await res.json()) as {
				success: boolean;
				error: {
					code: string;
					message: string;
					details: Array<{ path: string; message: string; code: string }>;
				};
			};
			assert.equal(body.success, false);
			assert.equal(body.error.code, ERROR_CODES.VALIDATION_ERROR);
			assert.equal(body.error.message, "Request validation failed");
			assert.equal(body.error.details.length, 2);
			assert.deepEqual(body.error.details.map((d) => d.path).sort(), [
				"age",
				"email",
			]);
		});
	});

	it("hides internal error details and stack traces by default", async () => {
		const { logger, logs } = createTestLogger();
		const router = Router();
		router.get("/boom", async () => {
			throw new Error("postgres://user:secret@db:5432/prod failed");
		});

		const app = createApp({ logger, routes: router });

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/boom`);
			assert.equal(res.status, 500);
			const body = (await res.json()) as {
				success: boolean;
				error: { code: string; message: string; stack?: string };
			};
			assert.deepEqual(body, {
				success: false,
				error: {
					code: ERROR_CODES.INTERNAL_ERROR,
					message: "An unexpected error occurred",
				},
			});
		});

		assert.ok(logs.some((log) => log.level === "error"));
	});

	it("includes stack trace only when includeErrorStack is true", async () => {
		const { logger } = createTestLogger();
		const router = Router();
		router.get("/boom", () => {
			throw new Error("Detailed dev error");
		});

		const app = createApp({ logger, routes: router, includeErrorStack: true });

		await withTestServer(app, async (baseUrl) => {
			const res = await fetch(`${baseUrl}/boom`);
			assert.equal(res.status, 500);
			const body = (await res.json()) as {
				success: boolean;
				error: { code: string; message: string; stack?: string };
			};
			assert.equal(body.error.message, "Detailed dev error");
			assert.equal(typeof body.error.stack, "string");
		});
	});
});
