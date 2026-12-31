import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getOwnerIncomeSummary, incomeQuerySchema } from './ownerIncome.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', validate({ query: incomeQuerySchema }), async (req, res, next) => {
  try {
    const data = await getOwnerIncomeSummary(
      (req as RequestWithMeta).user!.id,
      req.query.propertyId as string | undefined,
    );
    sendSuccess(res, data, 'Owner income summary retrieved');
  } catch (error) {
    next(error);
  }
});

export default router;
