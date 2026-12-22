import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../errors.ts";
import type { ErrorResponse } from "./contract.ts";

export const notFoundHandler: RequestHandler = (req) => {
  throw new AppError(404, "NOT_FOUND", `No route for ${req.method} ${req.path}`);
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  const appError = toAppError(error);
  const level = appError.status >= 500 ? "error" : "warn";
  req.log[level](
    { event: "request_failed", code: appError.code, status: appError.status, err: error },
    appError.message,
  );

  const body: ErrorResponse = {
    error: {
      code: appError.code,
      message: appError.message,
      requestId: req.id,
      details: appError.details,
    },
  };
  res.status(appError.status).json(body);
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  // Errors raised by express.json() carry a `type`.
  const type = (error as { type?: unknown } | null)?.type;
  if (type === "entity.parse.failed") {
    return new AppError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }
  if (type === "entity.too.large") {
    return new AppError(413, "PAYLOAD_TOO_LARGE", "The request body is too large.");
  }
  return new AppError(500, "INTERNAL_ERROR", "Something went wrong on the server.");
}
