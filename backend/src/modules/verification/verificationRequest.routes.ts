import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createVerificationRequestSchema,
  updateVerificationStatusSchema,
  verificationRequestParamsSchema,
  verificationRequestService,
  type CreateVerificationRequestInput,
  type UpdateVerificationStatusInput,
} from './verificationRequest.service.js';

const verificationRequestRouter = Router();

verificationRequestRouter.use(requireAuth);

verificationRequestRouter.post(
  '/',
  validate({ body: createVerificationRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const created = await verificationRequestService.createRequest(
        authUser.id,
        authUser.role,
        req.body as CreateVerificationRequestInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Verification request created successfully', 201);
    } catch (err) {
      next(err);
    }
  },
);

verificationRequestRouter.get('/mine', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authUser = (req as RequestWithMeta).user!;
    const items = await verificationRequestService.listMine(authUser.id);
    return sendSuccess(res, items, 'Verification requests retrieved successfully');
  } catch (err) {
    next(err);
  }
});

verificationRequestRouter.get(
  '/:id',
  validate({ params: verificationRequestParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const item = await verificationRequestService.getById(
        String(req.params.id),
        authUser.id,
        authUser.role,
      );
      return sendSuccess(res, item, 'Verification request retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

verificationRequestRouter.patch(
  '/:id/status',
  validate({ params: verificationRequestParamsSchema, body: updateVerificationStatusSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const updated = await verificationRequestService.transitionStatus(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as UpdateVerificationStatusInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Verification request status updated successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationRequestRouter;
