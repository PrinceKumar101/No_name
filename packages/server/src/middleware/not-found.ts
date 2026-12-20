import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";

export const notFound: RequestHandler = (req, _res, next) => {
	next(
		new AppError(
			`Route not found: ${req.method} ${req.originalUrl || req.url}`,
			{
				statusCode: 404,
				code: ERROR_CODES.NOT_FOUND,
			},
		),
	);
};
