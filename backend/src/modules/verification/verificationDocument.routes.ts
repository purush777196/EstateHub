import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  documentDownloadParamsSchema,
  documentMetaSchema,
  documentParamsSchema,
  MAX_DOC_SIZE_BYTES,
  verificationDocumentService,
  type DocumentMetaInput,
} from './verificationDocument.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOC_SIZE_BYTES },
});

const verificationDocumentRouter = Router();

verificationDocumentRouter.use(requireAuth);

verificationDocumentRouter.post(
  '/:id/documents',
  validate({ params: documentParamsSchema }),
  upload.single('file'),
  validate({ body: documentMetaSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const saved = await verificationDocumentService.uploadDocument(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.file,
        req.body as DocumentMetaInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, saved, 'Private verification document uploaded', 201);
    } catch (err) {
      next(err);
    }
  },
);

verificationDocumentRouter.get(
  '/:id/documents',
  validate({ params: documentParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const docs = await verificationDocumentService.listDocuments(
        String(req.params.id),
        authUser.id,
        authUser.role,
      );
      return sendSuccess(res, docs, 'Verification documents retrieved');
    } catch (err) {
      next(err);
    }
  },
);

verificationDocumentRouter.get(
  '/:id/documents/:docId/download',
  validate({ params: documentDownloadParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const fileInfo = await verificationDocumentService.getDocumentFile(
        String(req.params.id),
        String(req.params.docId),
        authUser.id,
        authUser.role,
      );
      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${fileInfo.originalName}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.sendFile(fileInfo.fullPath, (err) => {
        if (err) next(err);
      });
    } catch (err) {
      next(err);
    }
  },
);

export default verificationDocumentRouter;
