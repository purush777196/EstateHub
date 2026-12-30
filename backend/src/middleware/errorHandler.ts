import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { sendError } from '../utils/apiResponse.js';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400 && 'body' in err) {
    return sendError(res, 400, 'Malformed JSON request body', [
      { field: 'body', message: 'Request body must be valid JSON' },
    ]);
  }

  if (err instanceof ZodError) {
    return sendError(
      res,
      400,
      'Validation failed',
      err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return sendError(res, 409, 'Duplicate phone or profile record already exists');
    }
    if (err.code === 'P2025') {
      return sendError(res, 404, 'Requested record was not found');
    }
    return sendError(res, 400, `Database error (${err.code})`);
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    return sendError(res, 503, 'Database service unavailable');
  }

  if (err instanceof ApiError) {
    return sendError(res, err.statusCode, err.message, err.errors);
  }

  const msg = env.NODE_ENV === 'production' ? 'Internal server error' : err instanceof Error ? err.message : 'Internal server error';
  return sendError(res, 500, msg);
}
