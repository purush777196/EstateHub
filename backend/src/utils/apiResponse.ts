import type { Response } from 'express';
import type { ApiErrorDetail, PaginationMeta } from '../types/index.js';

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'Operation completed successfully',
  statusCode = 200,
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  message: string,
  errors: ApiErrorDetail[] = [],
) {
  return res.status(statusCode).json({
    success: false,
    message,
    errors,
  });
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  pagination: PaginationMeta,
  statusCode = 200,
) {
  return res.status(statusCode).json({
    success: true,
    data,
    pagination,
  });
}
