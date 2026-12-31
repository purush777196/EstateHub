import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { builderProfileSchema, getBuilderProfile, updateBuilderProfile } from './builderProfile.service.js';

const router = Router();
router.use(requireAuth, requireRole('BUILDER'));

router.get('/', async (req, res, next) => {
  try {
    const profile = await getBuilderProfile((req as RequestWithMeta).user!.id);
    sendSuccess(res, profile, 'Builder company profile retrieved');
  } catch (error) {
    next(error);
  }
});

router.put('/', validate({ body: builderProfileSchema }), async (req, res, next) => {
  try {
    const profile = await updateBuilderProfile((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, profile, 'Builder company profile saved');
  } catch (error) {
    next(error);
  }
});

export default router;
