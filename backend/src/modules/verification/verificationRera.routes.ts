import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  reraParamsSchema,
  saveReraSchema,
  verificationReraService,
  type SaveReraInput,
} from './verificationRera.service.js';

const verificationReraRouter = Router();

verificationReraRouter.use(requireAuth, requireRole('VERIFICATION_OFFICER', 'SUPER_ADMIN'));

verificationReraRouter.put(
  '/:id/rera',
  validate({ params: reraParamsSchema, body: saveReraSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const saved = await verificationReraService.saveReraInfo(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as SaveReraInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, saved, 'RERA information recorded');
    } catch (err) {
      next(err);
    }
  },
);

verificationReraRouter.get(
  '/:id/rera',
  validate({ params: reraParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await verificationReraService.getLatestReraInfo(String(req.params.id));
      return sendSuccess(res, data, 'RERA information retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationReraRouter;
