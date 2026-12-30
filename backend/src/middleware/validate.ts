import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';
import { ApiError } from '../utils/apiError.js';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          throw ApiError.badRequest(
            'Validation failed',
            result.error.issues.map((i) => ({
              field: `params.${i.path.join('.')}`,
              message: i.message,
            })),
          );
        }
        req.params = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          throw ApiError.badRequest(
            'Validation failed',
            result.error.issues.map((i) => ({
              field: `query.${i.path.join('.')}`,
              message: i.message,
            })),
          );
        }
        req.query = result.data;
      }

      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          throw ApiError.badRequest(
            'Validation failed',
            result.error.issues.map((i) => ({
              field: i.path.join('.') || 'body',
              message: i.message,
            })),
          );
        }
        req.body = result.data;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
