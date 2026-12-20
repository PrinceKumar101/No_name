import type { Express } from "express";
import { createServer, type Logger } from "../dist/index.js";

export interface RecordedLog {
	level: "debug" | "info" | "warn" | "error";
	message: string;
	meta?: Record<string, unknown>;
}

export function createTestLogger(): { logger: Logger; logs: RecordedLog[] } {
	const logs: RecordedLog[] = [];
	const logger: Logger = {
		debug: (message, meta) => logs.push({ level: "debug", message, meta }),
		info: (message, meta) => logs.push({ level: "info", message, meta }),
		warn: (message, meta) => logs.push({ level: "warn", message, meta }),
		error: (message, meta) => logs.push({ level: "error", message, meta }),
	};
	return { logger, logs };
}

export async function withTestServer(
	app: Express,
	run: (baseUrl: string) => Promise<void>,
): Promise<void> {
	const { logger } = createTestLogger();
	const instance = createServer(app, {
		host: "127.0.0.1",
		port: 0,
		logger,
		registerSignalHandlers: false,
	});

	const address = await instance.start();
	if (!address || typeof address === "string") {
		await instance.close();
		throw new Error("Expected TCP AddressInfo from test server");
	}

	const baseUrl = `http://127.0.0.1:${address.port}`;
	try {
		await run(baseUrl);
	} finally {
		await instance.close();
	}
}
