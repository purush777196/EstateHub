import {
  CampaignChannel,
  CampaignObjective,
  CampaignStatus,
} from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireAuth,
  requireOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  campaignService,
  type CreateCampaignInput,
} from './campaign.service.js';

export const createCampaignSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Campaign name must be at least 3 characters')
      .max(180, 'Campaign name cannot exceed 180 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Campaign description must be at least 10 characters')
      .max(2000, 'Campaign description cannot exceed 2000 characters'),
    objective: z.nativeEnum(CampaignObjective),
    targetAudience: z
      .string()
      .trim()
      .min(3, 'Target audience is required')
      .max(200, 'Target audience cannot exceed 200 characters'),
    targetCity: z
      .string()
      .trim()
      .min(2, 'Target city is required')
      .max(100, 'Target city cannot exceed 100 characters'),
    channel: z.nativeEnum(CampaignChannel).default(CampaignChannel.FEATURED_BANNER),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format'),
    budget: z.coerce
      .number({ invalid_type_error: 'Campaign budget must be a valid number' })
      .finite('Campaign budget must be finite')
      .positive('Campaign budget must be greater than zero')
      .max(999999999999.99, 'Campaign budget exceeds maximum allowed amount'),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Campaign end date must be on or after the start date',
    path: ['endDate'],
  });

export const listCampaignsQuerySchema = z.object({
  status: z.nativeEnum(CampaignStatus).optional(),
  search: z.string().trim().max(150).optional(),
});

const campaignRouter = Router();

campaignRouter.use(requireAuth, requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'));

const enforceManagerAccount = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return campaignService.findManagerUserId(targetUserId);
});

campaignRouter.post(
  '/',
  enforceManagerAccount,
  validate({ body: createCampaignSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as CreateCampaignInput;
      const created = await campaignService.createCampaign(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        created,
        'Marketing campaign saved as draft successfully',
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

campaignRouter.get(
  '/',
  enforceManagerAccount,
  validate({ query: listCampaignsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const query = req.query as z.infer<typeof listCampaignsQuerySchema>;
      const result = await campaignService.listCampaigns(
        authUser.id,
        authUser.role,
        query,
      );
      return sendSuccess(
        res,
        result,
        'Marketing campaigns retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

export default campaignRouter;
