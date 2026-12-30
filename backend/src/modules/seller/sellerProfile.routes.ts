import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getProfile, profileSchema, updateProfile } from './sellerProfile.service.js';

const router = Router();
router.use(requireAuth, requireRole('SELLER'));

router.get('/', async (req, res, next) => {
  try {
    const profile = await getProfile((req as RequestWithMeta).user!.id);
    sendSuccess(res, profile, 'Seller profile retrieved');
  } catch (error) {
    next(error);
  }
});

router.put('/', validate({ body: profileSchema }), async (req, res, next) => {
  try {
    const profile = await updateProfile((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, profile, 'Seller profile saved');
  } catch (error) {
    next(error);
  }
});

export default router;
