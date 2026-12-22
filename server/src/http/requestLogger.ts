import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import type { Logger } from "pino";

declare global {
  namespace Express {
    interface Request {
      id: string;
      /** Adds the request id to every line, so one request can be traced end to end. */
      log: Logger;
    }
  }
}

export function requestLogger(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const startedAt = performance.now();
    const { method, path } = req;
    req.id = randomUUID();
    req.log = logger.child({ requestId: req.id });
    res.setHeader("x-request-id", req.id);

    res.on("finish", () => {
      const durationMs = Math.round(performance.now() - startedAt);
      req.log.info(
        { event: "request_completed", method, path, status: res.statusCode, durationMs },
        "request completed",
      );
    });
    next();
  };
}
