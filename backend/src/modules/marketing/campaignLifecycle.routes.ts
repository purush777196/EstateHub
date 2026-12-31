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
  campaignLifecycleService,
  type UpdateCampaignDetailsInput,
} from './campaignLifecycle.service.js';

export const campaignIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid marketing campaign ID'),
});

export const updateCampaignSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Campaign name must be at least 3 characters')
      .max(180, 'Campaign name cannot exceed 180 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, 'Campaign description must be at least 10 characters')
      .max(2000, 'Campaign description cannot exceed 2000 characters')
      .optional(),
    objective: z.nativeEnum(CampaignObjective).optional(),
    targetAudience: z
      .string()
      .trim()
      .min(3, 'Target audience must be at least 3 characters')
      .max(200)
      .optional(),
    targetCity: z.string().trim().min(2).max(100).optional(),
    channel: z.nativeEnum(CampaignChannel).optional(),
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
    budget: z.coerce
      .number({ invalid_type_error: 'Campaign budget must be a valid number' })
      .finite('Campaign budget must be finite')
      .positive('Campaign budget must be greater than zero')
      .max(999999999999.99)
      .optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one field to update',
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'Campaign end date must be on or after the start date',
      path: ['endDate'],
    },
  );

export const updateCampaignStatusSchema = z.object({
  status: z.nativeEnum(CampaignStatus),
});

const campaignLifecycleRouter = Router();

campaignLifecycleRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

const enforceCampaignOwner = requireOwnership(async (req) => {
  return campaignLifecycleService.findCampaignManagerId(String(req.params.id));
});

campaignLifecycleRouter.patch(
  '/:id',
  validate({ params: campaignIdParamsSchema, body: updateCampaignSchema }),
  enforceCampaignOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as UpdateCampaignDetailsInput;
      const updated = await campaignLifecycleService.updateCampaignDetails(
        String(req.params.id),
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        updated,
        'Marketing campaign updated successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

campaignLifecycleRouter.patch(
  '/:id/status',
  validate({ params: campaignIdParamsSchema, body: updateCampaignStatusSchema }),
  enforceCampaignOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as z.infer<typeof updateCampaignStatusSchema>;
      const updated = await campaignLifecycleService.transitionCampaignStatus(
        String(req.params.id),
        authUser.id,
        authUser.role,
        body.status,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        updated,
        `Campaign status updated to ${updated.status}`,
      );
    } catch (err) {
      next(err);
    }
  },
);

export default campaignLifecycleRouter;
