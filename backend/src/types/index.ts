import type { Request } from 'express';

export interface RequestWithMeta extends Request {
  requestId?: string;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
