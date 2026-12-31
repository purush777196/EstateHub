import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  checklistParamsSchema,
  saveChecklistSchema,
  verificationChecklistService,
  type SaveChecklistInput,
} from './verificationChecklist.service.js';

const verificationChecklistRouter = Router();

verificationChecklistRouter.use(requireAuth, requireRole('VERIFICATION_OFFICER', 'SUPER_ADMIN'));

verificationChecklistRouter.put(
  '/:id/checklist',
  validate({ params: checklistParamsSchema, body: saveChecklistSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const saved = await verificationChecklistService.saveChecklist(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as SaveChecklistInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, saved, 'Document completeness checklist saved');
    } catch (err) {
      next(err);
    }
  },
);

verificationChecklistRouter.get(
  '/:id/checklist',
  validate({ params: checklistParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await verificationChecklistService.getLatestChecklist(String(req.params.id));
      return sendSuccess(res, data, 'Document completeness checklist retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationChecklistRouter;
