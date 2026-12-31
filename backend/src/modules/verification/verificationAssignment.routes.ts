import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  assignOfficerSchema,
  assignmentParamsSchema,
  updatePrioritySchema,
  verificationAssignmentService,
  type AssignOfficerInput,
  type UpdatePriorityInput,
} from './verificationAssignment.service.js';

const verificationAssignmentRouter = Router();

verificationAssignmentRouter.use(requireAuth, requireRole('VERIFICATION_OFFICER', 'SUPER_ADMIN'));

verificationAssignmentRouter.patch(
  '/:id/assign',
  validate({ params: assignmentParamsSchema, body: assignOfficerSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const updated = await verificationAssignmentService.assignOfficer(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as AssignOfficerInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Verification officer assigned successfully');
    } catch (err) {
      next(err);
    }
  },
);

verificationAssignmentRouter.patch(
  '/:id/priority',
  validate({ params: assignmentParamsSchema, body: updatePrioritySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const updated = await verificationAssignmentService.updatePriority(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as UpdatePriorityInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Verification request priority updated successfully');
    } catch (err) {
      next(err);
    }
  },
);

verificationAssignmentRouter.get(
  '/:id/assignment-history',
  validate({ params: assignmentParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const history = await verificationAssignmentService.getAssignmentHistory(String(req.params.id));
      return sendSuccess(res, history, 'Assignment history retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationAssignmentRouter;
