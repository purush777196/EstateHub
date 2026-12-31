import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  financeTransactionFilterService,
  transactionFilterQuerySchema,
  type TransactionFilterQuery,
} from './financeTransactionFilter.service.js';

const financeTransactionFilterRouter = Router();

financeTransactionFilterRouter.use(requireAuth, requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'));

financeTransactionFilterRouter.get(
  '/',
  validate({ query: transactionFilterQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await financeTransactionFilterService.listTransactions(
        req.query as unknown as TransactionFilterQuery,
      );
      return sendSuccess(res, result, 'Transactions retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default financeTransactionFilterRouter;
