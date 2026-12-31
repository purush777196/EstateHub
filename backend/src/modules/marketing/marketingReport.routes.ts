import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  marketingReportService,
  type MarketingReportQuery,
} from './marketingReport.service.js';

export const REPORT_TYPES = [
  'CAMPAIGN_PERFORMANCE',
  'LEAD_GENERATION',
  'EXPENDITURE',
  'CONVERSION_SUMMARY',
] as const;

export const REPORT_INTERVALS = ['daily', 'weekly', 'monthly'] as const;

export const reportQuerySchema = z
  .object({
    reportType: z.enum(REPORT_TYPES).optional(),
    interval: z.enum(REPORT_INTERVALS).optional(),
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
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'End date must be on or after start date',
      path: ['endDate'],
    },
  );

const marketingReportRouter = Router();

marketingReportRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

marketingReportRouter.get(
  '/export',
  validate({ query: reportQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const exported = await marketingReportService.exportReportCsv(
        req.query as MarketingReportQuery,
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${exported.filename}"`,
      );
      return res.status(200).send(exported.csvContent);
    } catch (error) {
      return next(error);
    }
  },
);

marketingReportRouter.get(
  '/',
  validate({ query: reportQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await marketingReportService.generateReport(
        req.query as MarketingReportQuery,
      );
      return sendSuccess(res, report, 'Marketing report generated', 200);
    } catch (error) {
      return next(error);
    }
  },
);

export default marketingReportRouter;
