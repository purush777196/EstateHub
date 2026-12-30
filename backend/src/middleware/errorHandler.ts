import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { RequestWithMeta } from '../types/index.js';
import { ApiError } from '../utils/apiError.js';
import { sendError } from '../utils/apiResponse.js';

function mapPrismaError(err: Prisma.PrismaClientKnownRequestError): ApiError {
  switch (err.code) {
    case 'P2002': {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'record';
      return ApiError.conflict(`Duplicate ${target} already exists`, [
        { field: target, message: 'Unique constraint violation' },
      ]);
    }
    case 'P2025':
      return ApiError.notFound('Requested record was not found');
    case 'P2003':
      return ApiError.badRequest('Invalid reference or foreign key constraint failed');
    case 'P2023':
      return ApiError.badRequest('Invalid identifier format');
    default:
      return ApiError.badRequest(`Database request error (${err.code})`);
  }
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const requestId = (req as RequestWithMeta).requestId;

  // Malformed JSON payload from express.json()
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
      err.issues.map((issue) => ({
        field: issue.path.join('.') || 'request',
        message: issue.message,
      })),
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const mapped = mapPrismaError(err);
    return sendError(res, mapped.statusCode, mapped.message, mapped.errors);
  }

  if (err instanceof Prisma.PrismaClientInitializationError || err instanceof Prisma.PrismaClientRustPanicError) {
    logger.error({ requestId, errName: err.name }, 'Database service error');
    return sendError(res, 503, 'Database service unavailable');
  }

  if (err instanceof ApiError) {
    if (err.statusCode >= 500) {
      logger.error({ requestId, message: err.message }, 'Operational server error');
    }
    return sendError(res, err.statusCode, err.message, err.errors);
  }

  const fallbackMessage =
    env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err instanceof Error
      ? err.message
      : 'Internal server error';

  logger.error(
    {
      requestId,
      errName: err instanceof Error ? err.name : 'UnknownError',
      stack: env.NODE_ENV === 'production' ? undefined : err instanceof Error ? err.stack : undefined,
    },
    'Unhandled application error',
  );

  return sendError(res, 500, fallbackMessage);
}
