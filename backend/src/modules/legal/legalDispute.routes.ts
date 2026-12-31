import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createDisputeSchema,
  disputeParamsSchema,
  legalDisputeService,
  transitionDisputeSchema,
  type CreateDisputeInput,
  type TransitionDisputeInput,
} from './legalDispute.service.js';

const legalDisputeRouter = Router();

legalDisputeRouter.use(requireAuth, requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'));

legalDisputeRouter.post(
  '/',
  validate({ body: createDisputeSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const created = await legalDisputeService.createCase(
        authUser.id,
        authUser.role,
        req.body as CreateDisputeInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Legal dispute case created', 201);
    } catch (err) {
      next(err);
    }
  },
);

legalDisputeRouter.get(
  '/:id',
  validate({ params: disputeParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await legalDisputeService.getLatest(String(req.params.id));
      return sendSuccess(res, data, 'Legal dispute case retrieved');
    } catch (err) {
      next(err);
    }
  },
);

legalDisputeRouter.patch(
  '/:id',
  validate({ params: disputeParamsSchema, body: transitionDisputeSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const updated = await legalDisputeService.transition(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as TransitionDisputeInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Legal dispute case updated');
    } catch (err) {
      next(err);
    }
  },
);

export default legalDisputeRouter;
