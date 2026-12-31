import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createExpenseSchema,
  financeExpenseService,
  listExpensesQuerySchema,
  type CreateExpenseInput,
  type ListExpensesQuery,
} from './financeExpense.service.js';

const financeExpenseRouter = Router();

financeExpenseRouter.use(requireAuth, requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'));

financeExpenseRouter.post(
  '/',
  validate({ body: createExpenseSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const created = await financeExpenseService.createExpense(
        authUser.id,
        authUser.role,
        req.body as CreateExpenseInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Platform expense recorded', 201);
    } catch (err) {
      next(err);
    }
  },
);

financeExpenseRouter.get(
  '/',
  validate({ query: listExpensesQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await financeExpenseService.listExpenses(
        req.query as unknown as ListExpensesQuery,
      );
      return sendSuccess(res, result, 'Platform expenses retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default financeExpenseRouter;
