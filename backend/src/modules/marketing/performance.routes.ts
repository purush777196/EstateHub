import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  performanceService,
  type PerformanceFilterQuery,
} from './performance.service.js';

export const performanceQuerySchema = z
  .object({
    campaignId: z.string().trim().uuid('Invalid campaign ID').optional(),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format')
      .optional(),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format')
      .optional(),
    granularity: z.enum(['daily', 'monthly']).optional(),
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'End date must be on or after start date',
      path: ['endDate'],
    },
  );

const performanceRouter = Router();

performanceRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

performanceRouter.get(
  '/summary',
  validate({ query: performanceQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await performanceService.getPerformanceSummary(
        req.query as PerformanceFilterQuery,
      );
      return sendSuccess(res, summary, 'Campaign performance summary fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

performanceRouter.get(
  '/trends',
  validate({ query: performanceQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const trends = await performanceService.getPerformanceTrends(
        req.query as PerformanceFilterQuery,
      );
      return sendSuccess(res, trends, 'Campaign performance trends fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

performanceRouter.get(
  '/',
  validate({ query: performanceQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await performanceService.getPerformanceReport(
        req.query as PerformanceFilterQuery,
      );
      return sendSuccess(res, report, 'Campaign performance report fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

export default performanceRouter;
