import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireAuth,
  requireBuyerProfileOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { viewHistoryService } from './viewHistory.service.js';

const propertyIdParamsSchema = z.object({
  propertyId: z.string().trim().uuid('Invalid property ID'),
});

const viewHistoryRouter = Router();

viewHistoryRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

const enforceBuyerOwnership = requireBuyerProfileOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return viewHistoryService.findOwnerUserId(targetUserId);
});

viewHistoryRouter.get(
  '/',
  enforceBuyerOwnership,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const history = await viewHistoryService.listViewHistory(authUser.id);
      return sendSuccess(res, history, 'View history retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

viewHistoryRouter.post(
  '/:propertyId',
  enforceBuyerOwnership,
  validate({ params: propertyIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { propertyId } = req.params as z.infer<typeof propertyIdParamsSchema>;
      const recorded = await viewHistoryService.recordView(authUser.id, propertyId);
      return sendSuccess(res, recorded, 'Property view recorded successfully');
    } catch (err) {
      next(err);
    }
  },
);

viewHistoryRouter.delete(
  '/:propertyId',
  enforceBuyerOwnership,
  validate({ params: propertyIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { propertyId } = req.params as z.infer<typeof propertyIdParamsSchema>;
      const removed = await viewHistoryService.removeEntry(authUser.id, propertyId);
      return sendSuccess(res, removed, 'View history entry removed');
    } catch (err) {
      next(err);
    }
  },
);

viewHistoryRouter.delete(
  '/',
  enforceBuyerOwnership,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const cleared = await viewHistoryService.clearHistory(authUser.id);
      return sendSuccess(res, cleared, 'View history cleared successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default viewHistoryRouter;
