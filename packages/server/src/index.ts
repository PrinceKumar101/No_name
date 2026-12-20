// Core factories

export {
	createDefaultLogger,
	DEFAULT_HEALTH_CONFIG,
	DEFAULT_RATE_LIMIT_CONFIG,
	DEFAULT_SERVER_CONFIG,
} from "./core/app-config.js";
export { createApp } from "./core/create-app.js";
export { createServer } from "./core/create-server.js";

// Errors
export { AppError, type AppErrorOptions } from "./errors/app-error.js";
export { ERROR_CODES, type ErrorCode } from "./errors/error-codes.js";
// Health checks
export { healthRoute } from "./health/health-route.js";
export type {
	DependencyCheckOutput,
	DependencyStatus,
	HealthCheckFn,
	HealthCheckResult,
	HealthOptions,
	HealthResponse,
	HealthStatus,
	ReadinessCheckEntry,
	ReadinessResponse,
} from "./health/health-types.js";
// Middleware
export { createCorsMiddleware } from "./middleware/cors.js";
export {
	createErrorHandler,
	errorHandler,
} from "./middleware/error-handler.js";
export { notFound } from "./middleware/not-found.js";
export { createRateLimiter } from "./middleware/rate-limiter.js";
export { createRequestLogger } from "./middleware/request-logger.js";

// Types
export type {
	CorsOptions,
	ErrorHandlerOptions,
	ErrorResponseBody,
	Logger,
	RateLimitOptions,
	RequestLoggerOptions,
} from "./types/middleware.js";
export type {
	BodyParserOptions,
	CleanupCallback,
	CreateAppOptions,
	CreateServerOptions,
	RouteMount,
	RouteRegistration,
	ServerInstance,
} from "./types/server-config.js";
