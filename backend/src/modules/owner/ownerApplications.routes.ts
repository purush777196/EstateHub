import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  applicationDecisionSchema,
  applicationIdParamSchema,
  applicationQuerySchema,
  getOwnerApplication,
  listOwnerApplications,
  reviewOwnerApplication,
} from './ownerApplications.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', validate({ query: applicationQuerySchema }), async (req, res, next) => {
  try {
    const apps = await listOwnerApplications(
      (req as RequestWithMeta).user!.id,
      req.query.status as string | undefined,
    );
    sendSuccess(res, apps, 'Rental applications retrieved');
  } catch (error) {
    next(error);
  }
});

router.get('/:id', validate({ params: applicationIdParamSchema }), async (req, res, next) => {
  try {
    const app = await getOwnerApplication(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, app, 'Rental application retrieved');
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id/decision',
  validate({ params: applicationIdParamSchema, body: applicationDecisionSchema }),
  async (req, res, next) => {
    try {
      const updated = await reviewOwnerApplication(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body.decision,
        req.body.note,
      );
      sendSuccess(res, updated, `Rental application ${req.body.decision.toLowerCase()}`);
    } catch (error) {
      next(error);
    }
  },
);

export default router;
