import { PropertyCategory } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  marketAnalyticsService,
  type MarketAnalyticsFilter,
} from './marketAnalytics.service.js';

export const marketAnalyticsQuerySchema = z
  .object({
    category: z.nativeEnum(PropertyCategory).optional(),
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
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'End date must be on or after start date',
      path: ['endDate'],
    },
  );

const marketAnalyticsRouter = Router();
const requireAnalyticsManager = [
  requireAuth,
  requireRole('ANALYTICS_MANAGER', 'SUPER_ADMIN'),
];

marketAnalyticsRouter.get(
  '/market-overview',
  ...requireAnalyticsManager,
  validate({ query: marketAnalyticsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const overview = await marketAnalyticsService.getMarketOverview(
        req.query as MarketAnalyticsFilter,
      );
      return sendSuccess(res, overview, 'Property market overview fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

marketAnalyticsRouter.get(
  '/property-distribution',
  ...requireAnalyticsManager,
  validate({ query: marketAnalyticsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const distribution = await marketAnalyticsService.getPropertyDistribution(
        req.query as MarketAnalyticsFilter,
      );
      return sendSuccess(
        res,
        distribution,
        'Property distribution fetched',
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

marketAnalyticsRouter.get(
  '/market-trends',
  ...requireAnalyticsManager,
  validate({ query: marketAnalyticsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const trends = await marketAnalyticsService.getMarketTrends(
        req.query as MarketAnalyticsFilter,
      );
      return sendSuccess(res, trends, 'Property market trends fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

export default marketAnalyticsRouter;
