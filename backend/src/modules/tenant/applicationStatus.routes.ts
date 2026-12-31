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
import { applicationStatusService } from './applicationStatus.service.js';

export const applicationIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid application ID'),
});

export const withdrawApplicationSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500, 'Withdrawal reason cannot exceed 500 characters')
    .optional(),
});

const applicationStatusRouter = Router();

applicationStatusRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceApplicationOwner = requireOwnership(async (req) => {
  return applicationStatusService.findApplicationTenantId(String(req.params.id));
});

applicationStatusRouter.get(
  '/:id',
  validate({ params: applicationIdParamsSchema }),
  enforceApplicationOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const details = await applicationStatusService.getApplicationDetails(
        String(req.params.id),
      );
      return sendSuccess(
        res,
        details,
        'Rental application details retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

applicationStatusRouter.patch(
  '/:id/withdraw',
  validate({ params: applicationIdParamsSchema, body: withdrawApplicationSchema }),
  enforceApplicationOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as z.infer<typeof withdrawApplicationSchema>;
      const updated = await applicationStatusService.withdrawApplication(
        String(req.params.id),
        authUser.id,
        authUser.role,
        body.reason,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        updated,
        'Rental application withdrawn successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

export default applicationStatusRouter;
