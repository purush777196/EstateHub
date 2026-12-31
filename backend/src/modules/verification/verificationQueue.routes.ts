import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  verificationQueueQuerySchema,
  verificationQueueService,
  type VerificationQueueQuery,
} from './verificationQueue.service.js';

const verificationQueueRouter = Router();

verificationQueueRouter.use(requireAuth, requireRole('VERIFICATION_OFFICER', 'SUPER_ADMIN'));

verificationQueueRouter.get(
  '/',
  validate({ query: verificationQueueQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const query = req.query as unknown as VerificationQueueQuery;
      const result = await verificationQueueService.listQueue(authUser.id, authUser.role, query);
      return sendSuccess(res, result, 'Verification queue retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationQueueRouter;
