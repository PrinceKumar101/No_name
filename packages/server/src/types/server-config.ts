import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { RequestHandler, Router } from "express";
import type { HealthOptions } from "../health/health-types.js";
import type { CorsOptions, Logger, RateLimitOptions } from "./middleware.js";

export interface BodyParserOptions {
	json?: boolean | { limit?: string | number };
	urlencoded?: boolean | { extended?: boolean; limit?: string | number };
}

export interface RouteMount {
	path: string;
	router: Router;
}

export type RouteRegistration = Router | RouteMount;

export interface CreateAppOptions {
	cors?: boolean | CorsOptions;
	rateLimit?: boolean | RateLimitOptions;
	bodyParser?: boolean | BodyParserOptions;
	logger?: Logger | false;
	routes?: RouteRegistration | RouteRegistration[];
	middleware?: RequestHandler[];
	health?: boolean | HealthOptions;
	includeErrorStack?: boolean;
	trustProxy?: boolean | number | string | string[];
}

export type CleanupCallback = () => Promise<void> | void;

export interface CreateServerOptions {
	port?: number;
	host?: string;
	logger?: Logger;
	shutdownTimeoutMs?: number;
	signals?: NodeJS.Signals[];
	registerSignalHandlers?: boolean;
	onCleanup?: CleanupCallback[];
}

export interface ServerInstance {
	readonly server: Server;
	readonly isRunning: () => boolean;
	readonly address: () => AddressInfo | string | null;
	start: () => Promise<AddressInfo | string | null>;
	close: () => Promise<void>;
	registerCleanup: (callback: CleanupCallback) => void;
}
