import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireAuth,
  requireBuyerProfileOwnership,
  requireOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { purchasesService } from './purchases.service.js';

export const purchaseIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid purchase ID'),
});

const purchasesRouter = Router();

purchasesRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

const enforceBuyerAccount = requireBuyerProfileOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return purchasesService.findOwnerUserId(targetUserId);
});

const enforcePurchaseOwner = requireOwnership(async (req) => {
  return purchasesService.findPurchaseBuyerId(String(req.params.id));
});

purchasesRouter.get(
  '/',
  enforceBuyerAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const result = await purchasesService.listPurchases(authUser.id);
      return sendSuccess(res, result, 'Purchase records retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

purchasesRouter.get(
  '/:id',
  validate({ params: purchaseIdParamsSchema }),
  enforcePurchaseOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { id } = req.params as z.infer<typeof purchaseIdParamsSchema>;
      const purchase = await purchasesService.getPurchaseById(
        id,
        authUser.id,
        authUser.role,
      );
      return sendSuccess(res, purchase, 'Purchase details retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

purchasesRouter.get(
  '/:id/milestones',
  validate({ params: purchaseIdParamsSchema }),
  enforcePurchaseOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { id } = req.params as z.infer<typeof purchaseIdParamsSchema>;
      const milestones = await purchasesService.getPurchaseMilestones(
        id,
        authUser.id,
        authUser.role,
      );
      return sendSuccess(res, milestones, 'Purchase milestones retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default purchasesRouter;
