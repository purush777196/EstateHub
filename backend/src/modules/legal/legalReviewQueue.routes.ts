import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  addLegalReviewNoteSchema,
  assignLegalReviewSchema,
  legalReviewParamsSchema,
  legalReviewQueueService,
  type AddLegalReviewNoteInput,
  type AssignLegalReviewInput,
} from './legalReviewQueue.service.js';

const legalReviewQueueRouter = Router();

legalReviewQueueRouter.use(requireAuth, requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'));

legalReviewQueueRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authUser = (req as RequestWithMeta).user!;
    const items = await legalReviewQueueService.listAssigned(authUser.id, authUser.role);
    return sendSuccess(res, items, 'Legal review queue retrieved');
  } catch (err) {
    next(err);
  }
});

legalReviewQueueRouter.patch(
  '/:id/assign',
  validate({ params: legalReviewParamsSchema, body: assignLegalReviewSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const result = await legalReviewQueueService.reassign(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as AssignLegalReviewInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, result, 'Legal review assigned');
    } catch (err) {
      next(err);
    }
  },
);

legalReviewQueueRouter.post(
  '/:id/notes',
  validate({ params: legalReviewParamsSchema, body: addLegalReviewNoteSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const result = await legalReviewQueueService.addNote(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as AddLegalReviewNoteInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, result, 'Review note recorded', 201);
    } catch (err) {
      next(err);
    }
  },
);

export default legalReviewQueueRouter;
