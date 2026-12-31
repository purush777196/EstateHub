import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireOwnership, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  updateVerificationProfileSchema,
  verificationProfileService,
  type UpdateVerificationProfileInput,
} from './verificationProfile.service.js';

const verificationProfileRouter = Router();

verificationProfileRouter.use(requireAuth, requireRole('VERIFICATION_OFFICER', 'SUPER_ADMIN'));

const enforceOfficerOwner = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return verificationProfileService.findOwnerUserId(targetUserId);
});

verificationProfileRouter.get(
  '/',
  enforceOfficerOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const profile = await verificationProfileService.getProfile(authUser.id);
      return sendSuccess(res, profile, 'Verification officer profile retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

verificationProfileRouter.put(
  '/',
  enforceOfficerOwner,
  validate({ body: updateVerificationProfileSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const input = req.body as UpdateVerificationProfileInput;
      const updated = await verificationProfileService.updateProfile(
        authUser.id,
        authUser.role,
        input,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Verification officer profile updated successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationProfileRouter;
