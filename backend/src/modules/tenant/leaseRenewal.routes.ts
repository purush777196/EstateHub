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
  leaseRenewalService,
  type CreateLeaseRenewalInput,
} from './leaseRenewal.service.js';

export const renewalIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid lease renewal request ID'),
});

export const createLeaseRenewalSchema = z.object({
  agreementId: z.string().trim().uuid('Valid rental agreement ID is required'),
  proposedDurationMonths: z.coerce
    .number({ invalid_type_error: 'Renewal duration must be a number' })
    .int('Renewal duration must be a whole number of months')
    .min(1, 'Renewal duration must be at least 1 month')
    .max(60, 'Renewal duration cannot exceed 60 months'),
  proposedStartDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Proposed start date must be YYYY-MM-DD')
    .optional(),
  message: z
    .string()
    .trim()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional(),
});

export const withdrawRenewalSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const leaseRenewalRouter = Router();

leaseRenewalRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceTenantAccount = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return leaseRenewalService.findOwnerUserId(targetUserId);
});

const enforceRenewalOwner = requireOwnership(async (req) => {
  return leaseRenewalService.findRenewalTenantId(String(req.params.id));
});

leaseRenewalRouter.post(
  '/',
  enforceTenantAccount,
  validate({ body: createLeaseRenewalSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as CreateLeaseRenewalInput;
      const created = await leaseRenewalService.submitRenewalRequest(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        created,
        'Lease renewal request submitted successfully',
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

leaseRenewalRouter.get(
  '/',
  enforceTenantAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const result = await leaseRenewalService.listRenewalRequests(authUser.id);
      return sendSuccess(
        res,
        result,
        'Lease renewal requests retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

leaseRenewalRouter.get(
  '/:id',
  validate({ params: renewalIdParamsSchema }),
  enforceRenewalOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const record = await leaseRenewalService.getRenewalRequestById(
        String(req.params.id),
      );
      return sendSuccess(
        res,
        record,
        'Lease renewal request details retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

leaseRenewalRouter.patch(
  '/:id/withdraw',
  validate({ params: renewalIdParamsSchema, body: withdrawRenewalSchema }),
  enforceRenewalOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as z.infer<typeof withdrawRenewalSchema>;
      const updated = await leaseRenewalService.withdrawRenewalRequest(
        String(req.params.id),
        authUser.id,
        authUser.role,
        body.reason,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        updated,
        'Lease renewal request withdrawn successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

export default leaseRenewalRouter;
