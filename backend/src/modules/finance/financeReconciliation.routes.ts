import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  financeReconciliationService,
  runReconciliationSchema,
  type RunReconciliationInput,
} from './financeReconciliation.service.js';

const financeReconciliationRouter = Router();

financeReconciliationRouter.use(requireAuth, requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'));

financeReconciliationRouter.post(
  '/run',
  validate({ body: runReconciliationSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const report = await financeReconciliationService.reconcile(
        authUser.id,
        authUser.role,
        req.body as RunReconciliationInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, report, 'Financial reconciliation completed');
    } catch (err) {
      next(err);
    }
  },
);

export default financeReconciliationRouter;
