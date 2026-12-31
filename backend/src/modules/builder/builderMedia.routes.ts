import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  addProjectMedia,
  addProjectMediaSchema,
  deleteProjectMedia,
  listProjectMedia,
  mediaDeleteParamsSchema,
  mediaParamsSchema,
} from './builderMedia.service.js';

const router = Router({ mergeParams: true });
router.use(requireAuth, requireRole('BUILDER'));

router.get('/', validate({ params: mediaParamsSchema }), async (req, res, next) => {
  try {
    const media = await listProjectMedia(
      (req as RequestWithMeta).user!.id,
      req.params.projectId as string,
    );
    sendSuccess(res, media, 'Project media retrieved');
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  validate({ params: mediaParamsSchema, body: addProjectMediaSchema }),
  async (req, res, next) => {
    try {
      const media = await addProjectMedia(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.body,
      );
      sendSuccess(res, media, 'Project image uploaded', 201);
    } catch (error) {
      next(error);
    }
  },
);

router.delete(
  '/:mediaId',
  validate({ params: mediaDeleteParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await deleteProjectMedia(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.params.mediaId as string,
      );
      sendSuccess(res, result, 'Project image deleted');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
