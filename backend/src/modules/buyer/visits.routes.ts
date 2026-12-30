import { VisitType } from '@prisma/client';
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
import { AVAILABLE_VISIT_SLOTS, visitsService } from './visits.service.js';

const dateStringSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const scheduleVisitSchema = z.object({
  propertyId: z.string().trim().uuid('Valid property ID is required'),
  scheduledDate: dateStringSchema,
  timeSlot: z.enum(AVAILABLE_VISIT_SLOTS, {
    errorMap: () => ({ message: 'Select a valid available time slot' }),
  }),
  visitType: z.nativeEnum(VisitType).default(VisitType.IN_PERSON),
  notes: z.string().trim().max(500, 'Notes cannot exceed 500 characters').optional(),
});

export const rescheduleVisitSchema = z.object({
  scheduledDate: dateStringSchema,
  timeSlot: z.enum(AVAILABLE_VISIT_SLOTS, {
    errorMap: () => ({ message: 'Select a valid available time slot' }),
  }),
  notes: z.string().trim().max(500, 'Notes cannot exceed 500 characters').optional(),
});

export const cancelVisitSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const visitIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid visit ID'),
});

const visitsRouter = Router();

visitsRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

const enforceBuyerAccount = requireBuyerProfileOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return visitsService.findOwnerUserId(targetUserId);
});

const enforceVisitOwner = requireOwnership(async (req) => {
  return visitsService.findVisitBuyerId(String(req.params.id));
});

visitsRouter.post(
  '/',
  enforceBuyerAccount,
  validate({ body: scheduleVisitSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as z.infer<typeof scheduleVisitSchema>;
      const created = await visitsService.scheduleVisit(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        created,
        'Visit request submitted and awaiting seller or agent confirmation',
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

visitsRouter.get(
  '/',
  enforceBuyerAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const result = await visitsService.listVisits(authUser.id);
      return sendSuccess(res, result, 'Property visits retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

visitsRouter.patch(
  '/:id/reschedule',
  validate({ params: visitIdParamsSchema, body: rescheduleVisitSchema }),
  enforceVisitOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const { id } = req.params as z.infer<typeof visitIdParamsSchema>;
      const body = req.body as z.infer<typeof rescheduleVisitSchema>;
      const updated = await visitsService.rescheduleVisit(
        id,
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        updated,
        'Visit rescheduled and awaiting seller or agent confirmation',
      );
    } catch (err) {
      next(err);
    }
  },
);

visitsRouter.patch(
  '/:id/cancel',
  validate({ params: visitIdParamsSchema, body: cancelVisitSchema }),
  enforceVisitOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const { id } = req.params as z.infer<typeof visitIdParamsSchema>;
      const body = req.body as z.infer<typeof cancelVisitSchema>;
      const updated = await visitsService.cancelVisit(
        id,
        authUser.id,
        authUser.role,
        body?.reason,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Property visit cancelled successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default visitsRouter;
