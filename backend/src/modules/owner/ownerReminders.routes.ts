import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  leaseIdParamSchema,
  listOverdueRent,
  reminderBodySchema,
  sendRentReminder,
} from './ownerReminders.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', async (req, res, next) => {
  try {
    const data = await listOverdueRent((req as RequestWithMeta).user!.id);
    sendSuccess(res, data, 'Overdue rent balances retrieved');
  } catch (error) {
    next(error);
  }
});

router.post(
  '/:leaseId/remind',
  validate({ params: leaseIdParamSchema, body: reminderBodySchema }),
  async (req, res, next) => {
    try {
      const result = await sendRentReminder(
        (req as RequestWithMeta).user!.id,
        req.params.leaseId as string,
        req.body,
      );
      sendSuccess(res, result, 'Rent reminder sent', 201);
    } catch (error) {
      next(error);
    }
  },
);

export default router;
