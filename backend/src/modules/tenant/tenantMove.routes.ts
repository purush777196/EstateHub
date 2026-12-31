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
  tenantMoveService,
  type SubmitMoveInInput,
  type SubmitMoveOutInput,
} from './tenantMove.service.js';

export const checklistItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(2).max(200),
  category: z.enum(['MOVE_IN', 'CONDITION']),
  checked: z.boolean(),
  conditionNote: z.string().trim().max(300).optional(),
});

export const submitMoveInSchema = z.object({
  agreementId: z.string().trim().uuid('Valid rental agreement ID is required'),
  moveInDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Move-in date must be YYYY-MM-DD'),
  keyHandoverConfirmed: z
    .boolean()
    .refine((v) => v === true, 'Key handover confirmation is required'),
  electricityMeterReading: z.coerce
    .number({ invalid_type_error: 'Electricity meter reading must be a number' })
    .finite()
    .min(0, 'Electricity meter reading cannot be negative')
    .max(9999999),
  waterMeterReading: z.coerce
    .number({ invalid_type_error: 'Water meter reading must be a number' })
    .finite()
    .min(0, 'Water meter reading cannot be negative')
    .max(9999999),
  checklistItems: z
    .array(checklistItemSchema)
    .min(1, 'At least one inspection checklist item is required'),
  notes: z.string().trim().max(1000).optional(),
});

export const submitMoveOutSchema = z.object({
  agreementId: z.string().trim().uuid('Valid rental agreement ID is required'),
  preferredMoveOutDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Preferred move-out date must be YYYY-MM-DD'),
  reason: z
    .string()
    .trim()
    .min(5, 'Move-out reason must be at least 5 characters')
    .max(1000, 'Move-out reason cannot exceed 1000 characters'),
  electricityMeterReading: z.coerce
    .number()
    .finite()
    .min(0)
    .max(9999999)
    .optional(),
  waterMeterReading: z.coerce
    .number()
    .finite()
    .min(0)
    .max(9999999)
    .optional(),
});

const tenantMoveRouter = Router();

tenantMoveRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceTenantAccount = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return tenantMoveService.findOwnerUserId(targetUserId);
});

tenantMoveRouter.get(
  '/move-management',
  enforceTenantAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const data = await tenantMoveService.getMoveManagementOverview(authUser.id);
      return sendSuccess(
        res,
        data,
        'Move-in and move-out overview retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

tenantMoveRouter.post(
  '/move-in',
  enforceTenantAccount,
  validate({ body: submitMoveInSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as SubmitMoveInInput;
      const created = await tenantMoveService.submitMoveIn(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        created,
        'Move-in checklist & readings recorded successfully',
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

tenantMoveRouter.post(
  '/move-out',
  enforceTenantAccount,
  validate({ body: submitMoveOutSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as SubmitMoveOutInput;
      const created = await tenantMoveService.submitMoveOut(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        created,
        'Move-out request submitted; pending owner inspection & confirmation',
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

tenantMoveRouter.get(
  '/move-history',
  enforceTenantAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const history = await tenantMoveService.getMoveHistory(authUser.id);
      return sendSuccess(
        res,
        history,
        'Move-in and move-out history retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

export default tenantMoveRouter;
