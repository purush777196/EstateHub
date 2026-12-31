import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  getOwnerLeaseHistory,
  leaseIdParamSchema,
  listOwnerLeases,
  renewalDecisionSchema,
  reviewLeaseRenewal,
} from './ownerLeases.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', async (req, res, next) => {
  try {
    const leases = await listOwnerLeases((req as RequestWithMeta).user!.id);
    sendSuccess(res, leases, 'Owner leases retrieved');
  } catch (error) {
    next(error);
  }
});

router.get('/:id/history', validate({ params: leaseIdParamSchema }), async (req, res, next) => {
  try {
    const history = await getOwnerLeaseHistory(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, history, 'Lease renewal history retrieved');
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id/renewal',
  validate({ params: leaseIdParamSchema, body: renewalDecisionSchema }),
  async (req, res, next) => {
    try {
      const result = await reviewLeaseRenewal(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, result, `Lease renewal ${req.body.decision.toLowerCase()}`);
    } catch (error) {
      next(error);
    }
  },
);

export default router;
