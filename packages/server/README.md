# `@repo/server`

Reusable shared HTTP server infrastructure package for StreamForge microservices.

`@repo/server` owns **server infrastructure**, not business logic. Individual microservices retain complete ownership of their routes, controllers, services, repositories, database models, authentication rules, and environment variables.

## Features

- **Application factory (`createApp`)** with configurable CORS, body parsing, request logging, optional rate limiting, custom middleware, custom routers, health checks, 404 handling, and centralized error handling.
- **HTTP server factory (`createServer`)** with startup error handling, graceful shutdown for `SIGTERM`/`SIGINT`, deduplicated process signal listeners, no forced `process.exit()`, and LIFO resource cleanup callbacks.
- **Standardized error handling** (`AppError`, `ERROR_CODES`, `createErrorHandler`, `errorHandler`) with first-class `ZodError` formatting, malformed JSON detection, and safe production responses.
- **Independently reusable middleware** (`createCorsMiddleware`, `createRateLimiter`, `createRequestLogger`, `notFound`).
- **Health and readiness endpoints** (`healthRoute`) with `GET /health` (liveness) and `GET /ready` (dependency checks with per-check timeouts and safe error redaction).
- **Strict TypeScript ESM build** with declaration files and source maps.

## Installation (Workspace Dependency)

Add `@repo/server` to a microservice's `package.json`:

```json
{
  "dependencies": {
    "@repo/server": "workspace:*",
    "express": "^5.3.0",
    "zod": "^4.6.7"
  }
}
```

Then run `pnpm install` from the monorepo root.

## Public Exports

| Export | Description |
| --- | --- |
| `createApp` | Creates and configures an Express application. |
| `createServer` | Wraps an Express app in an HTTP server with graceful shutdown. |
| `createDefaultLogger` | Creates a minimal structured JSON console logger. |
| `AppError` | Operational error class with `statusCode`, `code`, `details`, and `isOperational`. |
| `ERROR_CODES` | Standard error code constants (`BAD_REQUEST`, `VALIDATION_ERROR`, `NOT_FOUND`, etc.). |
| `createCorsMiddleware` | Configurable CORS middleware factory. |
| `createRateLimiter` | Configurable rate-limiting middleware factory returning standard error JSON. |
| `createRequestLogger` | Request logging middleware with injectable `Logger` and optional `skip`. |
| `notFound` | Standardized 404 handler forwarding an `AppError`. |
| `createErrorHandler` / `errorHandler` | Centralized Express error handler. |
| `healthRoute` | Router factory providing `GET /health` and `GET /ready`. |
| `DEFAULT_SERVER_CONFIG`, `DEFAULT_RATE_LIMIT_CONFIG`, `DEFAULT_HEALTH_CONFIG` | Default configuration constants. |
| Types | `CreateAppOptions`, `CreateServerOptions`, `ServerInstance`, `CleanupCallback`, `BodyParserOptions`, `RouteMount`, `RouteRegistration`, `AppErrorOptions`, `ErrorCode`, `ErrorHandlerOptions`, `ErrorResponseBody`, `Logger`, `CorsOptions`, `RateLimitOptions`, `RequestLoggerOptions`, `HealthOptions`, `HealthCheckFn`, `HealthCheckResult`, `HealthResponse`, `ReadinessResponse`, `ReadinessCheckEntry`, `HealthStatus`, `DependencyStatus`, `DependencyCheckOutput`. |

## Middleware Execution Order

`createApp()` registers middleware in this order:

1. `app.disable("x-powered-by")` and optional `trust proxy`
2. Request logger (`createRequestLogger`) — captures latency and status for every request
3. CORS (`createCorsMiddleware`) — handles preflight requests early
4. Rate limiter (`createRateLimiter`) — optional (disabled unless `rateLimit` is passed)
5. Body parsers (`express.json()`, `express.urlencoded({ extended: true })`)
6. Health routes (`healthRoute`) — enabled by default at `/health` and `/ready`
7. Custom pre-route middleware (`middleware`)
8. Service-specific routes (`routes`)
9. Standardized 404 handler (`notFound`)
10. Centralized error handler (`createErrorHandler`)

## Configuration Options

### `createApp(options?)`

| Option | Default | Description |
| --- | --- | --- |
| `cors` | Enabled (`origin: true`, `credentials: true`) | Pass `CorsOptions` to customize or `false` to disable. |
| `rateLimit` | Disabled (`false`) | Pass `true` for defaults (100 req / 15 min) or `RateLimitOptions`. |
| `bodyParser` | Enabled (`json` + `urlencoded`) | Pass `BodyParserOptions` to customize limits or `false` to disable. |
| `logger` | `createDefaultLogger()` | Pass a custom `Logger` adapter or `false` to disable request/error logging. |
| `health` | Enabled (`/health`, `/ready`) | Pass `HealthOptions` or `false` to disable. |
| `middleware` | `[]` | Array of Express `RequestHandler` functions executed before routes. |
| `routes` | `undefined` | Single `Router`, `{ path, router }`, or array of either. |
| `includeErrorStack` | `false` | When `true`, includes stack traces and raw unexpected error messages (use only in local dev). |
| `trustProxy` | `undefined` | Forwarded to `app.set("trust proxy", ...)`. |

### `createServer(app, options?)`

| Option | Default | Description |
| --- | --- | --- |
| `host` | `"0.0.0.0"` | Interface to bind. |
| `port` | `3000` | Port to listen on (`0` for ephemeral port in tests). |
| `logger` | `createDefaultLogger()` | Logger used for lifecycle events. |
| `shutdownTimeoutMs` | `10_000` | Timeout before forcefully closing idle connections during shutdown. |
| `signals` | `["SIGTERM", "SIGINT"]` | OS signals that trigger graceful shutdown. |
| `registerSignalHandlers` | `true` | Attach shared process signal handlers while the server is running. |
| `onCleanup` | `[]` | Async/sync cleanup callbacks run in LIFO order after the HTTP server stops accepting connections. |

## Error Handling Conventions

All errors returned by `errorHandler` and `notFound` use a consistent JSON envelope:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      {
        "path": "email",
        "message": "Invalid email address",
        "code": "invalid_format"
      }
    ]
  }
}
```

- Throw `AppError` for expected domain or HTTP errors.
- `ZodError` instances are automatically mapped to `400 VALIDATION_ERROR`.
- Malformed JSON request bodies are mapped to `400 BAD_REQUEST`.
- Unexpected errors return `500 INTERNAL_ERROR` with a generic message unless `includeErrorStack: true` is explicitly set.

## Health Checks

- `GET /health` returns `200` with `{ status: "ok", timestamp, uptime }`.
- `GET /ready` executes all registered dependency checks in parallel with a configurable timeout (`checkTimeoutMs`, default `5000ms`).
  - Returns `200` when every check reports `"up"` / `true`.
  - Returns `503` if any check reports `"down"` / `false`, throws, or times out.
  - Thrown error messages are intentionally redacted to `"Dependency check failed"` so credentials and internal connection strings are never exposed.

## Graceful Shutdown

`createServer()` maintains a module-level signal registry so multiple server instances share a single listener per signal instead of registering duplicate listeners. Listeners are automatically removed when the last server closes.

`@repo/server` never calls `process.exit()` during ordinary library use. Cleanup callbacks run in reverse (LIFO) order; if one callback throws, the error is logged and remaining callbacks still execute.

## Complete Microservice Example

```ts
import { Router } from "express";
import { z } from "zod";
import {
  AppError,
  createApp,
  createDefaultLogger,
  createServer,
  ERROR_CODES,
} from "@repo/server";

const logger = createDefaultLogger();

// Service owns its own schemas, controllers, and routes
const createItemSchema = z.object({
  name: z.string().min(1),
});

const itemsRouter = Router();

itemsRouter.get("/:id", async (req, res) => {
  const { id } = req.params;
  if (id === "missing") {
    throw new AppError("Item not found", {
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }
  res.json({ id, name: "Example" });
});

itemsRouter.post("/", async (req, res) => {
  // ZodError is automatically formatted into 400 VALIDATION_ERROR
  const input = createItemSchema.parse(req.body);
  res.status(201).json({ id: "new-id", ...input });
});

// Service owns its own configuration / env parsing
const port = Number(process.env.PORT ?? 3001);
const isDev = process.env.NODE_ENV === "development";

const app = createApp({
  logger,
  cors: { origin: ["http://localhost:3000"] },
  rateLimit: { windowMs: 60_000, limit: 60 },
  includeErrorStack: isDev,
  health: {
    checks: {
      database: async () => true,
      messageBroker: async () => ({ status: "up" }),
    },
  },
  middleware: [
    (_req, res, next) => {
      res.setHeader("x-service-name", "items-service");
      next();
    },
  ],
  routes: [{ path: "/api/v1/items", router: itemsRouter }],
});

const server = createServer(app, {
  port,
  logger,
  onCleanup: [
    async () => {
      // Close database pool, message broker, etc.
      logger.info("Released service resources");
    },
  ],
});

await server.start();
```

## Development Scripts

From `packages/server/`:

- `pnpm build` — Compile `src/` to `dist/` with `.d.ts` declarations and source maps.
- `pnpm check-types` — Type-check `src/` and `tests/` without emitting.
- `pnpm test` — Build and run all unit/integration tests with Node's built-in test runner.
- `pnpm lint` / `pnpm lint:fix` — Run Biome checks on `src/` and `tests/`.
