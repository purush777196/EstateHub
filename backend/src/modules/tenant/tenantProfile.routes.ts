import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  requireAuth,
  requireOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  tenantProfileService,
  updateTenantProfileSchema,
  type UpdateTenantProfileInput,
} from './tenantProfile.service.js';

const tenantProfileRouter = Router();

tenantProfileRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceTenantOwner = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return tenantProfileService.findOwnerUserId(targetUserId);
});

tenantProfileRouter.get(
  '/',
  enforceTenantOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const profile = await tenantProfileService.getTenantProfile(authUser.id);
      return sendSuccess(res, profile, 'Tenant profile retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

tenantProfileRouter.put(
  '/',
  enforceTenantOwner,
  validate({ body: updateTenantProfileSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const input = req.body as UpdateTenantProfileInput;
      const updated = await tenantProfileService.updateTenantProfile(
        authUser.id,
        authUser.role,
        input,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Tenant profile updated successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default tenantProfileRouter;
