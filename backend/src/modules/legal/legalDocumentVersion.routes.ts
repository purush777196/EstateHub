import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createVersionSchema,
  legalDocumentVersionService,
  versionParamsSchema,
  type CreateVersionInput,
} from './legalDocumentVersion.service.js';

const legalDocumentVersionRouter = Router();

legalDocumentVersionRouter.use(requireAuth);

legalDocumentVersionRouter.post(
  '/:id/versions',
  requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'),
  validate({ params: versionParamsSchema, body: createVersionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const created = await legalDocumentVersionService.appendVersion(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as CreateVersionInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Immutable document version created', 201);
    } catch (err) {
      next(err);
    }
  },
);

legalDocumentVersionRouter.get(
  '/:id/versions',
  validate({ params: versionParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const versions = await legalDocumentVersionService.listVersions(
        String(req.params.id),
        authUser.id,
        authUser.role,
      );
      return sendSuccess(res, versions, 'Document version history retrieved');
    } catch (err) {
      next(err);
    }
  },
);

legalDocumentVersionRouter.patch('/:id/versions/:versionId', (_req, _res, next) => {
  try {
    legalDocumentVersionService.rejectMutation();
  } catch (err) {
    next(err);
  }
});

legalDocumentVersionRouter.delete('/:id/versions/:versionId', (_req, _res, next) => {
  try {
    legalDocumentVersionService.rejectMutation();
  } catch (err) {
    next(err);
  }
});

export default legalDocumentVersionRouter;
