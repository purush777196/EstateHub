import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { approvalDetails, changeApproval } from './listingApproval.service.js';

// Mounted behind requireAuth and requireRole('SELLER').
const router = Router();
const params = z.object({ id: z.string().uuid() });

router.post('/:id/submit', validate({ params, body: z.object({}).strict().optional() }), async (req, res, next) => {
  try {
    const { user, requestId } = req as RequestWithMeta;
    const listing = await changeApproval(String(req.params.id), {
      ownerId: user!.id, status: 'PENDING_APPROVAL',
    }, requestId);
    sendSuccess(res, listing, 'Listing submitted for approval');
  } catch (error) {
    next(error);
  }
});

for (const kind of ['status', 'history'] as const) {
  router.get('/:id/approval-' + kind, validate({ params }), async (req, res, next) => {
    try {
      const details = await approvalDetails((req as RequestWithMeta).user!.id, String(req.params.id));
      sendSuccess(res, kind === 'status' ? details.summary : details.history, 'Approval ' + kind + ' retrieved');
    } catch (error) {
      next(error);
    }
  });
}

export default router;
