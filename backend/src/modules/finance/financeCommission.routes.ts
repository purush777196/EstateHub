import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  calculateCommissionSchema,
  financeCommissionService,
  type CalculateCommissionInput,
} from './financeCommission.service.js';

const financeCommissionRouter = Router();

financeCommissionRouter.use(requireAuth, requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'));

financeCommissionRouter.post(
  '/calculate',
  validate({ body: calculateCommissionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const result = await financeCommissionService.calculateAndRecord(
        authUser.id,
        authUser.role,
        req.body as CalculateCommissionInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, result, 'Agent commission calculated', 201);
    } catch (err) {
      next(err);
    }
  },
);

financeCommissionRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const agentId = typeof req.query.agentId === 'string' ? req.query.agentId : undefined;
    const items = await financeCommissionService.listCommissions(agentId);
    return sendSuccess(res, items, 'Commission calculations retrieved');
  } catch (err) {
    next(err);
  }
});

export default financeCommissionRouter;
