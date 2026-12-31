import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  legalDocumentUploadService,
  legalUploadParamsSchema,
  MAX_LEGAL_FILE_BYTES,
} from './legalDocumentUpload.service.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_LEGAL_FILE_BYTES },
});

const legalDocumentUploadRouter = Router();

legalDocumentUploadRouter.use(requireAuth);

legalDocumentUploadRouter.post(
  '/:id/upload',
  validate({ params: legalUploadParamsSchema }),
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const saved = await legalDocumentUploadService.uploadFile(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.file,
        reqMeta.requestId,
      );
      return sendSuccess(res, saved, 'Private legal document uploaded', 201);
    } catch (err) {
      next(err);
    }
  },
);

legalDocumentUploadRouter.get(
  '/:id/download',
  validate({ params: legalUploadParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const fileInfo = await legalDocumentUploadService.getLatestFile(
        String(req.params.id),
        authUser.id,
        authUser.role,
      );
      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${fileInfo.originalName}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(fileInfo.fullPath, (err) => {
        if (err) next(err);
      });
    } catch (err) {
      next(err);
    }
  },
);

export default legalDocumentUploadRouter;
