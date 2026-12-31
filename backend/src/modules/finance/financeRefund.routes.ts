import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createRefundSchema,
  decideRefundParamsSchema,
  decideRefundSchema,
  financeRefundService,
  type CreateRefundInput,
  type DecideRefundInput,
} from './financeRefund.service.js';

const financeRefundRouter = Router();

financeRefundRouter.use(requireAuth);

financeRefundRouter.post(
  '/',
  validate({ body: createRefundSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const created = await financeRefundService.requestRefund(
        authUser.id,
        authUser.role,
        req.body as CreateRefundInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Refund request submitted', 201);
    } catch (err) {
      next(err);
    }
  },
);

financeRefundRouter.post(
  '/:refundId/decision',
  requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'),
  validate({ params: decideRefundParamsSchema, body: decideRefundSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const decided = await financeRefundService.decideRefund(
        String(req.params.refundId),
        authUser.id,
        authUser.role,
        req.body as DecideRefundInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, decided, 'Refund decision recorded');
    } catch (err) {
      next(err);
    }
  },
);

export default financeRefundRouter;
