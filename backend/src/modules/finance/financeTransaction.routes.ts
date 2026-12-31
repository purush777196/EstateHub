import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createTransactionSchema,
  financeTransactionService,
  transactionParamsSchema,
  type CreateTransactionInput,
} from './financeTransaction.service.js';

const financeTransactionRouter = Router();

financeTransactionRouter.use(requireAuth, requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'));

financeTransactionRouter.post(
  '/',
  validate({ body: createTransactionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const result = await financeTransactionService.createTransaction(
        authUser.id,
        authUser.role,
        req.body as CreateTransactionInput,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        result.transaction,
        result.duplicate ? 'Existing transaction returned (idempotent)' : 'Transaction created',
        result.duplicate ? 200 : 201,
      );
    } catch (err) {
      next(err);
    }
  },
);

financeTransactionRouter.get(
  '/:id',
  validate({ params: transactionParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tx = await financeTransactionService.getById(String(req.params.id));
      return sendSuccess(res, tx, 'Transaction retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default financeTransactionRouter;
