import { Router } from 'express';
import {
  requireAuth,
  requireBuyerProfileOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { buyerProfileController } from './buyer.controller.js';
import { updateBuyerProfileSchema } from './buyer.schema.js';
import { buyerProfileService } from './buyer.service.js';

const buyerRouter = Router();

buyerRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

const enforceProfileOwner = requireBuyerProfileOwnership(async (req) => {
  const userId = (req as RequestWithMeta).user?.id;
  if (!userId) return null;
  return buyerProfileService.findOwnerUserId(userId);
});

buyerRouter.get('/profile', enforceProfileOwner, buyerProfileController.getProfile);
buyerRouter.put(
  '/profile',
  enforceProfileOwner,
  validateBody(updateBuyerProfileSchema),
  buyerProfileController.updateProfile,
);

export default buyerRouter;
