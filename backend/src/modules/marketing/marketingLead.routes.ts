import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  marketingLeadService,
  type CreateMarketingLeadInput,
  type MarketingLeadSource,
  type MarketingLeadStatus,
} from './marketingLead.service.js';

export const LEAD_SOURCES = [
  'SEARCH_ADS',
  'SOCIAL_MEDIA',
  'EMAIL_CAMPAIGN',
  'FEATURED_BANNER',
  'ORGANIC_PORTAL',
  'REFERRAL',
] as const;

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'CONVERTED', 'CLOSED'] as const;

export const leadIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid campaign lead ID'),
});

export const listLeadsQuerySchema = z.object({
  campaignId: z.string().trim().uuid('Invalid campaign ID').optional(),
  source: z.enum(LEAD_SOURCES).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  search: z.string().trim().max(120).optional(),
});

export const createLeadSchema = z.object({
  campaignId: z.string().trim().uuid('Select a valid marketing campaign'),
  customerName: z
    .string()
    .trim()
    .min(2, 'Customer name must be at least 2 characters')
    .max(120, 'Customer name cannot exceed 120 characters'),
  customerEmail: z
    .string()
    .trim()
    .email('Provide a valid customer email address')
    .max(180),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[+\d\s-]{7,20}$/, 'Provide a valid phone number')
    .optional(),
  source: z.enum(LEAD_SOURCES),
  consentGranted: z.literal(true, {
    errorMap: () => ({
      message: 'Explicit customer consent is required to record a lead',
    }),
  }),
  consentTimestamp: z.string().trim().max(64).optional(),
  propertyInterest: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(400).optional(),
});

export const updateLeadStatusSchema = z.object({
  status: z.enum(LEAD_STATUSES),
});

const marketingLeadRouter = Router();

marketingLeadRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

marketingLeadRouter.get(
  '/summary',
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const summary = await marketingLeadService.getLeadSummary();
      return sendSuccess(res, summary, 'Campaign lead summary fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

marketingLeadRouter.get(
  '/',
  validate({ query: listLeadsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as {
        campaignId?: string;
        source?: MarketingLeadSource;
        status?: MarketingLeadStatus;
        search?: string;
      };
      const result = await marketingLeadService.listLeads(query);
      return sendSuccess(res, result, 'Campaign leads fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

marketingLeadRouter.post(
  '/',
  validate({ body: createLeadSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const created = await marketingLeadService.createLead(
        authReq.user!.id,
        authReq.user!.role,
        req.body as CreateMarketingLeadInput,
      );
      return sendSuccess(
        res,
        created,
        'Campaign lead recorded successfully',
        201,
      );
    } catch (error) {
      return next(error);
    }
  },
);

marketingLeadRouter.patch(
  '/:id/status',
  validate({ params: leadIdParamsSchema, body: updateLeadStatusSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const { status } = req.body as z.infer<typeof updateLeadStatusSchema>;
      const updated = await marketingLeadService.updateLeadStatus(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
        status,
      );
      return sendSuccess(
        res,
        updated,
        `Lead status updated to ${updated.status}`,
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

export default marketingLeadRouter;
