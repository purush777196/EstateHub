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
import { savedRentalsService } from './savedRentals.service.js';

const propertyIdParamsSchema = z.object({
  propertyId: z.string().trim().uuid('Invalid rental property ID'),
});

const savedRentalsRouter = Router();

savedRentalsRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceTenantOwner = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return savedRentalsService.findOwnerUserId(targetUserId);
});

savedRentalsRouter.get(
  '/',
  enforceTenantOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const result = await savedRentalsService.listSavedRentals(authUser.id);
      return sendSuccess(res, result, 'Saved rentals retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

savedRentalsRouter.post(
  '/:propertyId',
  enforceTenantOwner,
  validate({ params: propertyIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { propertyId } = req.params as z.infer<typeof propertyIdParamsSchema>;
      const saved = await savedRentalsService.saveRental(authUser.id, propertyId);
      return sendSuccess(res, saved, 'Rental property saved successfully', 201);
    } catch (err) {
      next(err);
    }
  },
);

savedRentalsRouter.delete(
  '/:propertyId',
  enforceTenantOwner,
  validate({ params: propertyIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { propertyId } = req.params as z.infer<typeof propertyIdParamsSchema>;
      const removed = await savedRentalsService.removeSavedRental(authUser.id, propertyId);
      return sendSuccess(res, removed, 'Rental property removed from saved list');
    } catch (err) {
      next(err);
    }
  },
);

export default savedRentalsRouter;
