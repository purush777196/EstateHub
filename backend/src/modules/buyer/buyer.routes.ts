import { Router } from 'express';
import {
  requireAuth,
  requireBuyerProfileOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { buyerProfileController } from './buyer.controller.js';
import { updateBuyerProfileSchema } from './buyer.schema.js';
import enquiriesRouter from './enquiries.routes.js';
import favouritesRouter from './favourites.routes.js';
import offersRouter from './offers.routes.js';
import purchasesRouter from './purchases.routes.js';
import viewHistoryRouter from './viewHistory.routes.js';
import visitsRouter from './visits.routes.js';

const buyerRouter = Router();

buyerRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

const enforceProfileOwner = requireBuyerProfileOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  return (req.params.userId ? String(req.params.userId) : reqMeta.user?.id) ?? null;
});

buyerRouter.get('/profile', enforceProfileOwner, buyerProfileController.getProfile);
buyerRouter.put(
  '/profile',
  enforceProfileOwner,
  validate({ body: updateBuyerProfileSchema }),
  buyerProfileController.updateProfile,
);

buyerRouter.use('/favourites', favouritesRouter);
buyerRouter.use('/view-history', viewHistoryRouter);
buyerRouter.use('/enquiries', enquiriesRouter);
buyerRouter.use('/visits', visitsRouter);
buyerRouter.use('/offers', offersRouter);
buyerRouter.use('/purchases', purchasesRouter);

export default buyerRouter;
