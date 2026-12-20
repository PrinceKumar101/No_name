import express, { type Express } from "express";
import { healthRoute } from "../health/health-route.js";
import { createCorsMiddleware } from "../middleware/cors.js";
import { createErrorHandler } from "../middleware/error-handler.js";
import { notFound } from "../middleware/not-found.js";
import { createRateLimiter } from "../middleware/rate-limiter.js";
import { createRequestLogger } from "../middleware/request-logger.js";
import type {
	BodyParserOptions,
	CreateAppOptions,
	RouteRegistration,
} from "../types/server-config.js";
import { createDefaultLogger, DEFAULT_HEALTH_CONFIG } from "./app-config.js";

function isRouteMount(
	registration: RouteRegistration,
): registration is { path: string; router: express.Router } {
	return (
		typeof registration === "object" &&
		registration !== null &&
		"path" in registration &&
		"router" in registration
	);
}

function registerBodyParsers(
	app: Express,
	bodyParser: boolean | BodyParserOptions = true,
): void {
	if (bodyParser === false) {
		return;
	}

	const options: BodyParserOptions = bodyParser === true ? {} : bodyParser;

	if (options.json !== false) {
		const jsonOptions =
			typeof options.json === "object" ? options.json : undefined;
		app.use(express.json(jsonOptions));
	}

	if (options.urlencoded !== false) {
		const urlencodedOptions =
			typeof options.urlencoded === "object"
				? { extended: true, ...options.urlencoded }
				: { extended: true };
		app.use(express.urlencoded(urlencodedOptions));
	}
}

export function createApp(options: CreateAppOptions = {}): Express {
	const app = express();
	app.disable("x-powered-by");

	if (options.trustProxy !== undefined) {
		app.set("trust proxy", options.trustProxy);
	}

	const logger =
		options.logger === false
			? undefined
			: (options.logger ?? createDefaultLogger());

	// 1. Request logging
	if (logger) {
		app.use(createRequestLogger({ logger }));
	}

	// 2. CORS
	if (options.cors !== false) {
		const corsOptions =
			typeof options.cors === "object" ? options.cors : undefined;
		app.use(createCorsMiddleware(corsOptions));
	}

	// 3. Optional rate limiting
	if (options.rateLimit) {
		const rateLimitOptions =
			typeof options.rateLimit === "object" ? options.rateLimit : undefined;
		app.use(createRateLimiter(rateLimitOptions));
	}

	// 4. Body parsing
	registerBodyParsers(app, options.bodyParser);

	// 5. Health & readiness endpoints
	if (options.health !== false) {
		const healthOptions =
			typeof options.health === "object" ? options.health : {};
		const basePath = healthOptions.basePath ?? DEFAULT_HEALTH_CONFIG.basePath;
		if (basePath) {
			app.use(basePath, healthRoute(healthOptions));
		} else {
			app.use(healthRoute(healthOptions));
		}
	}

	// 6. Custom pre-route middleware
	if (options.middleware) {
		for (const handler of options.middleware) {
			app.use(handler);
		}
	}

	// 7. Service-specific routes
	if (options.routes) {
		const registrations = Array.isArray(options.routes)
			? options.routes
			: [options.routes];
		for (const registration of registrations) {
			if (isRouteMount(registration)) {
				app.use(registration.path, registration.router);
			} else {
				app.use(registration);
			}
		}
	}

	// 8. Standardized 404 handler
	app.use(notFound);

	// 9. Centralized error handler
	app.use(
		createErrorHandler({
			logger,
			includeStack: options.includeErrorStack ?? false,
		}),
	);

	return app;
}
