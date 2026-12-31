import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  requireAuth,
  requireOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { rentalApplicationService } from './rentalApplication.service.js';
import {
  createRentalApplicationSchema,
  type CreateRentalApplicationInput,
} from './rentalApplicationValidation.js';

const rentalApplicationRouter = Router();

rentalApplicationRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceTenantAccount = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return rentalApplicationService.findOwnerUserId(targetUserId);
});

rentalApplicationRouter.post(
  '/',
  enforceTenantAccount,
  validate({ body: createRentalApplicationSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as CreateRentalApplicationInput;
      const created = await rentalApplicationService.submitApplication(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Rental application submitted successfully', 201);
    } catch (err) {
      next(err);
    }
  },
);

rentalApplicationRouter.get(
  '/',
  enforceTenantAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const result = await rentalApplicationService.listTenantApplications(authUser.id);
      return sendSuccess(res, result, 'Rental applications retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default rentalApplicationRouter;
