import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getOwnerProfile, ownerProfileSchema, upsertOwnerProfile } from './ownerProfile.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', async (req, res, next) => {
  try {
    const profile = await getOwnerProfile((req as RequestWithMeta).user!.id);
    sendSuccess(res, profile, 'Owner profile retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: ownerProfileSchema }), async (req, res, next) => {
  try {
    const profile = await upsertOwnerProfile((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, profile, 'Owner profile created', 201);
  } catch (error) {
    next(error);
  }
});

router.put('/', validate({ body: ownerProfileSchema }), async (req, res, next) => {
  try {
    const profile = await upsertOwnerProfile((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, profile, 'Owner profile saved');
  } catch (error) {
    next(error);
  }
});

export default router;
