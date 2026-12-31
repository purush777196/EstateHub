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
  campaignBudgetService,
  type UpdateCampaignBudgetInput,
} from './campaignBudget.service.js';

export const budgetCampaignIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid marketing campaign ID'),
});

export const updateCampaignBudgetSchema = z.object({
  budget: z.coerce
    .number({ invalid_type_error: 'Campaign budget must be a valid number' })
    .finite('Campaign budget must be finite')
    .positive('Campaign budget must be greater than zero')
    .max(999999999999.99, 'Campaign budget exceeds maximum limit'),
  reason: z
    .string()
    .trim()
    .max(500, 'Adjustment reason cannot exceed 500 characters')
    .optional(),
});

const campaignBudgetRouter = Router();

campaignBudgetRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

const enforceCampaignOwner = requireOwnership(async (req) => {
  return campaignBudgetService.findCampaignManagerId(String(req.params.id));
});

campaignBudgetRouter.get(
  '/:id/budget',
  validate({ params: budgetCampaignIdParamsSchema }),
  enforceCampaignOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const budgetDetails = await campaignBudgetService.getCampaignBudget(
        String(req.params.id),
      );
      return sendSuccess(
        res,
        budgetDetails,
        'Campaign budget retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

campaignBudgetRouter.patch(
  '/:id/budget',
  validate({
    params: budgetCampaignIdParamsSchema,
    body: updateCampaignBudgetSchema,
  }),
  enforceCampaignOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as UpdateCampaignBudgetInput;
      const updated = await campaignBudgetService.updateCampaignBudget(
        String(req.params.id),
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        updated,
        'Campaign budget updated successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

export default campaignBudgetRouter;
