import { API_CONSTANTS } from '../constants/index.js';
import type { PaginationMeta } from '../types/index.js';

export interface PaginationOptions {
  defaultLimit?: number;
  maxLimit?: number;
}

export function parsePagination(
  query: { page?: unknown; limit?: unknown },
  options: PaginationOptions = {},
) {
  const maxLimit = options.maxLimit ?? API_CONSTANTS.MAX_LIMIT;
  const defaultLimit = options.defaultLimit ?? API_CONSTANTS.DEFAULT_LIMIT;

  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : API_CONSTANTS.DEFAULT_PAGE;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : defaultLimit;

  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  const safeTotal = Math.max(0, total);
  const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / limit);
  return {
    page,
    limit,
    total: safeTotal,
    totalPages,
  };
}
