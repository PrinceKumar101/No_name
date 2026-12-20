import cors from "cors";
import type { RequestHandler } from "express";
import type { CorsOptions } from "../types/middleware.js";

export function createCorsMiddleware(
	options: CorsOptions = {},
): RequestHandler {
	return cors({
		origin: true,
		credentials: true,
		methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
		...options,
	});
}
