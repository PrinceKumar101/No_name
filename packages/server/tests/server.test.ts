import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createApp, createServer } from "../dist/index.js";
import { createTestLogger } from "./helpers.js";

describe("createServer", () => {
	it("starts, serves requests, runs cleanup callbacks in LIFO order, and closes gracefully", async () => {
		const { logger } = createTestLogger();
		const app = createApp({ logger });
		const events: string[] = [];

		const instance = createServer(app, {
			host: "127.0.0.1",
			port: 0,
			logger,
			registerSignalHandlers: false,
			onCleanup: [
				async () => {
					events.push("db-disconnect");
				},
			],
		});

		instance.registerCleanup(() => {
			events.push("broker-disconnect");
		});

		const address = await instance.start();
		assert.ok(address && typeof address === "object");
		assert.equal(instance.isRunning(), true);

		const res = await fetch(`http://127.0.0.1:${address.port}/health`);
		assert.equal(res.status, 200);

		await instance.close();
		assert.equal(instance.isRunning(), false);
		assert.deepEqual(events, ["broker-disconnect", "db-disconnect"]);
	});

	it("continues running remaining cleanup callbacks when one throws", async () => {
		const { logger, logs } = createTestLogger();
		const app = createApp({ logger });
		const events: string[] = [];

		const instance = createServer(app, {
			host: "127.0.0.1",
			port: 0,
			logger,
			registerSignalHandlers: false,
		});

		instance.registerCleanup(() => {
			events.push("second");
		});
		instance.registerCleanup(() => {
			throw new Error("cleanup boom");
		});

		await instance.start();
		await instance.close();

		assert.deepEqual(events, ["second"]);
		assert.ok(
			logs.some(
				(log) =>
					log.level === "error" && log.message === "Cleanup callback failed",
			),
		);
	});

	it("rejects start() on startup error such as EADDRINUSE", async () => {
		const { logger } = createTestLogger();
		const app = createApp({ logger });

		const first = createServer(app, {
			host: "127.0.0.1",
			port: 0,
			logger,
			registerSignalHandlers: false,
		});
		const address = await first.start();
		assert.ok(address && typeof address === "object");

		const second = createServer(app, {
			host: "127.0.0.1",
			port: address.port,
			logger,
			registerSignalHandlers: false,
		});

		try {
			await assert.rejects(() => second.start(), /EADDRINUSE/);
		} finally {
			await first.close();
			await second.close();
		}
	});

	it("registers only one process signal listener across multiple servers and removes it on close", async () => {
		const { logger } = createTestLogger();
		const app = createApp({ logger });
		const initialCount = process.listenerCount("SIGTERM");

		const s1 = createServer(app, {
			host: "127.0.0.1",
			port: 0,
			logger,
			signals: ["SIGTERM"],
		});
		const s2 = createServer(app, {
			host: "127.0.0.1",
			port: 0,
			logger,
			signals: ["SIGTERM"],
		});

		await s1.start();
		await s2.start();
		assert.equal(process.listenerCount("SIGTERM"), initialCount + 1);

		await s1.close();
		assert.equal(process.listenerCount("SIGTERM"), initialCount + 1);

		await s2.close();
		assert.equal(process.listenerCount("SIGTERM"), initialCount);
	});
});
