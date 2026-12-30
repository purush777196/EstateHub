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
import { offersService } from './offers.service.js';

export const createOfferSchema = z.object({
  propertyId: z.string().trim().uuid('Valid property ID is required'),
  offerAmount: z.coerce
    .number({ invalid_type_error: 'Offer amount must be a valid number' })
    .finite('Offer amount must be finite')
    .positive('Offer amount must be a positive number'),
  message: z.string().trim().max(1000, 'Message cannot exceed 1000 characters').optional(),
});

export const withdrawOfferSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const respondToCounterofferSchema = z
  .object({
    action: z.enum(['ACCEPT', 'REJECT', 'COUNTER']),
    counterAmount: z.coerce
      .number({ invalid_type_error: 'Counteroffer amount must be a valid number' })
      .finite('Counteroffer amount must be finite')
      .positive('Counteroffer amount must be positive')
      .max(9999999999999.99)
      .refine(value => Number(value.toFixed(2)) === value, 'Use at most two decimal places')
      .optional(),
    message: z.string().trim().max(1000, 'Message cannot exceed 1000 characters').optional(),
  })
  .refine(
    (data) =>
      data.action !== 'COUNTER' ||
      (data.counterAmount !== undefined && data.counterAmount > 0),
    {
      message: 'A positive counteroffer amount is required when submitting a counteroffer',
      path: ['counterAmount'],
    },
  );

export const offerIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid offer ID'),
});

const offersRouter = Router();

offersRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

const enforceBuyerAccount = requireBuyerProfileOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return offersService.findOwnerUserId(targetUserId);
});

const enforceOfferOwner = requireOwnership(async (req) => {
  return offersService.findOfferBuyerId(String(req.params.id));
});

offersRouter.post(
  '/',
  enforceBuyerAccount,
  validate({ body: createOfferSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as z.infer<typeof createOfferSchema>;
      const created = await offersService.createOffer(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Purchase offer submitted successfully', 201);
    } catch (err) {
      next(err);
    }
  },
);

offersRouter.get(
  '/',
  enforceBuyerAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const result = await offersService.listOffers(authUser.id);
      return sendSuccess(res, result, 'Purchase offers retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

offersRouter.get(
  '/:id',
  validate({ params: offerIdParamsSchema }),
  enforceOfferOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const { id } = req.params as z.infer<typeof offerIdParamsSchema>;
      const offer = await offersService.getOfferById(id, authUser.id, authUser.role);
      return sendSuccess(res, offer, 'Purchase offer retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

offersRouter.patch(
  '/:id/withdraw',
  validate({ params: offerIdParamsSchema, body: withdrawOfferSchema }),
  enforceOfferOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const { id } = req.params as z.infer<typeof offerIdParamsSchema>;
      const body = req.body as z.infer<typeof withdrawOfferSchema>;
      const updated = await offersService.withdrawOffer(
        id,
        authUser.id,
        authUser.role,
        body?.reason,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Purchase offer withdrawn successfully');
    } catch (err) {
      next(err);
    }
  },
);

offersRouter.post(
  '/:id/respond',
  validate({ params: offerIdParamsSchema, body: respondToCounterofferSchema }),
  enforceOfferOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const { id } = req.params as z.infer<typeof offerIdParamsSchema>;
      const body = req.body as z.infer<typeof respondToCounterofferSchema>;
      const updated = await offersService.respondToCounteroffer(
        id,
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Counteroffer response recorded successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default offersRouter;
