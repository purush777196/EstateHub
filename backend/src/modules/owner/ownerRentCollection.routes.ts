import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getOwnerRentCollection, rentQuerySchema } from './ownerRentCollection.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', validate({ query: rentQuerySchema }), async (req, res, next) => {
  try {
    const data = await getOwnerRentCollection(
      (req as RequestWithMeta).user!.id,
      req.query as { propertyId?: string; tenantId?: string },
    );
    sendSuccess(res, data, 'Owner rent collection retrieved');
  } catch (error) {
    next(error);
  }
});

export default router;
