import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import { pinoHttp } from 'pino-http';
import { logger } from '../config/logger.js';
import type { RequestWithMeta } from '../types/index.js';

export function attachRequestId(req: RequestWithMeta, res: Response, next: NextFunction) {
  const incomingId = req.header('x-request-id');
  const requestId = incomingId && incomingId.trim().length > 0 ? incomingId.trim() : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export const requestLogger = pinoHttp({
  logger,
  genReqId: (req) => (req as RequestWithMeta).requestId ?? crypto.randomUUID(),
  customLogLevel: (_req, res, err) => {
    if (res.statusCode >= 500 || err) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
});
