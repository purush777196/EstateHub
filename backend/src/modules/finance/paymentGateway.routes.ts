import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createSandboxOrderSchema,
  paymentGatewayService,
  type CreateSandboxOrderInput,
} from './paymentGateway.service.js';

const paymentGatewayRouter = Router();

paymentGatewayRouter.use(requireAuth, requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'));

paymentGatewayRouter.post(
  '/orders',
  validate({ body: createSandboxOrderSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const order = await paymentGatewayService.createSandboxOrder(
        authUser.id,
        authUser.role,
        req.body as CreateSandboxOrderInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, order, 'Sandbox payment order created', order.reused ? 200 : 201);
    } catch (err) {
      next(err);
    }
  },
);

export default paymentGatewayRouter;
