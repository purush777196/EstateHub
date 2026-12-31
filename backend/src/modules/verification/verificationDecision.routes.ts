import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  decisionParamsSchema,
  recordDecisionSchema,
  verificationDecisionService,
  type RecordDecisionInput,
} from './verificationDecision.service.js';

const verificationDecisionRouter = Router();

verificationDecisionRouter.use(requireAuth, requireRole('VERIFICATION_OFFICER', 'SUPER_ADMIN'));

verificationDecisionRouter.post(
  '/:id/decision',
  validate({ params: decisionParamsSchema, body: recordDecisionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const result = await verificationDecisionService.recordDecision(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as RecordDecisionInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, result, 'Verification decision recorded');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationDecisionRouter;
