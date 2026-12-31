import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  expiryQuerySchema,
  legalExpiryReminderService,
  type ExpiryQuery,
} from './legalExpiryReminder.service.js';

const legalExpiryReminderRouter = Router();

legalExpiryReminderRouter.use(requireAuth, requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'));

legalExpiryReminderRouter.get(
  '/',
  validate({ query: expiryQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as unknown as ExpiryQuery;
      const items = await legalExpiryReminderService.findExpiring(query.daysAhead);
      return sendSuccess(res, items, 'Upcoming agreement expirations retrieved');
    } catch (err) {
      next(err);
    }
  },
);

legalExpiryReminderRouter.post(
  '/issue',
  validate({ query: expiryQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const query = req.query as unknown as ExpiryQuery;
      const result = await legalExpiryReminderService.issueReminders(
        authUser.id,
        authUser.role,
        query.daysAhead,
        reqMeta.requestId,
      );
      return sendSuccess(res, result, 'Deduplicated expiry reminders processed');
    } catch (err) {
      next(err);
    }
  },
);

export default legalExpiryReminderRouter;
