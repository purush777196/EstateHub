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
import { favouritesService } from './favourites.service.js';

const propertyIdParamsSchema = z.object({
  propertyId: z.string().trim().uuid('Invalid property ID'),
});

const favouritesRouter = Router();

favouritesRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

const enforceBuyerOwnership = requireBuyerProfileOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return favouritesService.findOwnerUserId(targetUserId);
});

favouritesRouter.get(
  '/',
  enforceBuyerOwnership,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const result = await favouritesService.listFavourites(authUser.id);
      return sendSuccess(res, result, 'Favourite properties retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

favouritesRouter.post(
  '/:propertyId',
  enforceBuyerOwnership,
  validate({ params: propertyIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { propertyId } = req.params as z.infer<typeof propertyIdParamsSchema>;
      const created = await favouritesService.addFavourite(authUser.id, propertyId);
      return sendSuccess(res, created, 'Property added to favourites', 201);
    } catch (err) {
      next(err);
    }
  },
);

favouritesRouter.delete(
  '/:propertyId',
  enforceBuyerOwnership,
  validate({ params: propertyIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { propertyId } = req.params as z.infer<typeof propertyIdParamsSchema>;
      const removed = await favouritesService.removeFavourite(authUser.id, propertyId);
      return sendSuccess(res, removed, 'Property removed from favourites');
    } catch (err) {
      next(err);
    }
  },
);

export default favouritesRouter;
