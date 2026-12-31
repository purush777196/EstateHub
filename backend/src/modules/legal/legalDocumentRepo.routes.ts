import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createLegalDocumentSchema,
  legalDocumentParamsSchema,
  legalDocumentRepoService,
  type CreateLegalDocumentInput,
} from './legalDocumentRepo.service.js';

const legalDocumentRepoRouter = Router();

legalDocumentRepoRouter.use(requireAuth);

legalDocumentRepoRouter.post(
  '/',
  requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'),
  validate({ body: createLegalDocumentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const doc = await legalDocumentRepoService.createDocument(
        authUser.id,
        authUser.role,
        req.body as CreateLegalDocumentInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, doc, 'Legal document cataloged', 201);
    } catch (err) {
      next(err);
    }
  },
);

legalDocumentRepoRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authUser = (req as RequestWithMeta).user!;
    const propertyId = typeof req.query.propertyId === 'string' ? req.query.propertyId : undefined;
    const docs = await legalDocumentRepoService.listDocuments(
      authUser.id,
      authUser.role,
      propertyId,
    );
    return sendSuccess(res, docs, 'Legal documents retrieved');
  } catch (err) {
    next(err);
  }
});

legalDocumentRepoRouter.get(
  '/:id',
  validate({ params: legalDocumentParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const doc = await legalDocumentRepoService.getById(
        String(req.params.id),
        authUser.id,
        authUser.role,
      );
      return sendSuccess(res, doc, 'Legal document retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default legalDocumentRepoRouter;
