import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { ApiError } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { changeImages, checkUpload } from './propertyMedia.service.js';
import { maxBytes, maxImages } from './propertyMedia.storage.js';

// Mounted after authentication and the SELLER role check.
const router = Router();
const path = '/:id/images';
const uuid = z.string().uuid();
const params = z.object({ id: uuid });
const parse = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes + 1, files: maxImages, fields: 0 },
}).array('images', maxImages);

const upload: RequestHandler = async (req, res, next) => {
  try {
    await checkUpload((req as RequestWithMeta).user!.id, String(req.params.id));
    parse(req, res, error => {
      if (!error) return next();
      next(error.code === 'LIMIT_FILE_SIZE' ? new ApiError(413, 'Maximum 5 MB per image')
        : ApiError.badRequest('Upload up to 10 files in the images field'));
    });
  } catch (error) {
    next(error);
  }
};

function apply(kind: 'upload' | 'remove' | 'cover' | 'reorder'): RequestHandler {
  return async (req, res, next) => {
    try {
      const change = kind === 'upload' ? { kind, files: (req.files ?? []) as Express.Multer.File[] } as const
        : kind === 'reorder' ? { kind, imageIds: req.body.imageIds } as const
        : { kind, imageId: kind === 'remove' ? String(req.params.imageId) : req.body.imageId };
      const images = await changeImages((req as RequestWithMeta).user!.id, String(req.params.id), change);
      sendSuccess(res, images, 'Gallery updated', kind === 'upload' ? 201 : 200);
    } catch (error) {
      next(error);
    }
  };
}

router.post(path, validate({ params }), upload, apply('upload'));
router.delete(path + '/:imageId', validate({ params: params.extend({ imageId: uuid }) }), apply('remove'));
router.patch(path + '/cover', validate({ params, body: z.object({ imageId: uuid }).strict() }), apply('cover'));
router.patch(path + '/reorder', validate({
  params, body: z.object({ imageIds: z.array(uuid).min(1).max(maxImages) }).strict(),
}), apply('reorder'));

export default router;
