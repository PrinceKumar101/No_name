import http from "node:http";
import type { AddressInfo } from "node:net";
import type { Express } from "express";
import type {
	CleanupCallback,
	CreateServerOptions,
	ServerInstance,
} from "../types/server-config.js";
import { createDefaultLogger, DEFAULT_SERVER_CONFIG } from "./app-config.js";

type ShutdownHandler = (signal: NodeJS.Signals) => Promise<void>;

interface SignalRegistryEntry {
	handlers: Set<ShutdownHandler>;
	listener: () => void;
}

const signalRegistry = new Map<NodeJS.Signals, SignalRegistryEntry>();

function registerSignalHandler(
	signal: NodeJS.Signals,
	handler: ShutdownHandler,
): void {
	let entry = signalRegistry.get(signal);

	if (!entry) {
		const handlers = new Set<ShutdownHandler>();
		const listener = () => {
			for (const registeredHandler of Array.from(handlers)) {
				void registeredHandler(signal);
			}
		};

		entry = { handlers, listener };
		signalRegistry.set(signal, entry);
		process.on(signal, listener);
	}

	entry.handlers.add(handler);
}

function unregisterSignalHandler(
	signal: NodeJS.Signals,
	handler: ShutdownHandler,
): void {
	const entry = signalRegistry.get(signal);
	if (!entry) {
		return;
	}

	entry.handlers.delete(handler);

	if (entry.handlers.size === 0) {
		process.off(signal, entry.listener);
		signalRegistry.delete(signal);
	}
}

export function createServer(
	app: Express,
	options: CreateServerOptions = {},
): ServerInstance {
	const port = options.port ?? DEFAULT_SERVER_CONFIG.port;
	const host = options.host ?? DEFAULT_SERVER_CONFIG.host;
	const logger = options.logger ?? createDefaultLogger();
	const shutdownTimeoutMs =
		options.shutdownTimeoutMs ?? DEFAULT_SERVER_CONFIG.shutdownTimeoutMs;
	const signals = options.signals ?? DEFAULT_SERVER_CONFIG.signals;
	const shouldRegisterSignals = options.registerSignalHandlers ?? true;

	const server = http.createServer(app);
	const cleanupCallbacks: CleanupCallback[] = [...(options.onCleanup ?? [])];

	let running = false;
	let closingPromise: Promise<void> | null = null;
	let signalsRegistered = false;

	const runShutdown = async (signal?: NodeJS.Signals): Promise<void> => {
		if (signal) {
			logger.info("Shutdown signal received", { signal });
		}
		try {
			await close();
		} catch (error) {
			logger.error("Error during graceful shutdown", {
				signal,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	};

	const onSignal: ShutdownHandler = (signal) => runShutdown(signal);

	const attachSignalHandlers = (): void => {
		if (!shouldRegisterSignals || signalsRegistered) {
			return;
		}
		for (const signal of signals) {
			registerSignalHandler(signal, onSignal);
		}
		signalsRegistered = true;
	};

	const detachSignalHandlers = (): void => {
		if (!signalsRegistered) {
			return;
		}
		for (const signal of signals) {
			unregisterSignalHandler(signal, onSignal);
		}
		signalsRegistered = false;
	};

	const runCleanupCallbacks = async (): Promise<void> => {
		for (const callback of [...cleanupCallbacks].reverse()) {
			try {
				await callback();
			} catch (error) {
				logger.error("Cleanup callback failed", {
					error: error instanceof Error ? error.message : String(error),
				});
			}
		}
	};

	const close = async (): Promise<void> => {
		if (closingPromise) {
			return closingPromise;
		}

		detachSignalHandlers();

		if (!running && !server.listening) {
			closingPromise = runCleanupCallbacks().finally(() => {
				closingPromise = null;
			});
			return closingPromise;
		}

		closingPromise = new Promise<void>((resolve, reject) => {
			let settled = false;

			const timer = setTimeout(() => {
				if (!settled) {
					settled = true;
					logger.warn("Graceful shutdown timed out, closing idle connections", {
						shutdownTimeoutMs,
					});
					server.closeAllConnections?.();
					reject(
						new Error(`Server shutdown timed out after ${shutdownTimeoutMs}ms`),
					);
				}
			}, shutdownTimeoutMs);

			timer.unref?.();

			server.close((err) => {
				clearTimeout(timer);
				running = false;
				if (settled) {
					return;
				}
				settled = true;
				if (err) {
					reject(err);
				} else {
					resolve();
				}
			});
		})
			.then(async () => {
				await runCleanupCallbacks();
				logger.info("HTTP server closed gracefully");
			})
			.finally(() => {
				closingPromise = null;
			});

		return closingPromise;
	};

	const start = async (): Promise<AddressInfo | string | null> => {
		if (running) {
			return server.address();
		}

		return new Promise<AddressInfo | string | null>((resolve, reject) => {
			const onError = (error: Error) => {
				server.off("listening", onListening);
				running = false;
				logger.error("Failed to start HTTP server", {
					host,
					port,
					error: error.message,
				});
				reject(error);
			};

			const onListening = () => {
				server.off("error", onError);
				running = true;
				attachSignalHandlers();
				const address = server.address();
				logger.info("HTTP server started", {
					host,
					port:
						typeof address === "object" && address !== null
							? address.port
							: port,
				});
				resolve(address);
			};

			server.once("error", onError);
			server.once("listening", onListening);
			server.listen(port, host);
		});
	};

	const registerCleanup = (callback: CleanupCallback): void => {
		cleanupCallbacks.push(callback);
	};

	return {
		server,
		isRunning: () => running,
		address: () => server.address(),
		start,
		close,
		registerCleanup,
	};
}
