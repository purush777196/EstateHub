import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  completeAgentReminder,
  createAgentReminder,
  deleteAgentReminder,
  listAgentReminders,
  reminderIdParamSchema,
  reminderSchema,
  reminderUpdateSchema,
  updateAgentReminder,
} from './agentReminders.service.js';

const router = Router();
router.use(requireAuth, requireRole('AGENT'));

router.get('/', async (req, res, next) => {
  try {
    const data = await listAgentReminders((req as RequestWithMeta).user!.id);
    sendSuccess(res, data, 'Agent reminders retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: reminderSchema }), async (req, res, next) => {
  try {
    const reminder = await createAgentReminder((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, reminder, 'Follow-up reminder created', 201);
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id',
  validate({ params: reminderIdParamSchema, body: reminderUpdateSchema }),
  async (req, res, next) => {
    try {
      const reminder = await updateAgentReminder(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, reminder, 'Follow-up reminder updated');
    } catch (error) {
      next(error);
    }
  },
);

router.patch('/:id/complete', validate({ params: reminderIdParamSchema }), async (req, res, next) => {
  try {
    const reminder = await completeAgentReminder(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, reminder, 'Follow-up reminder completed');
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', validate({ params: reminderIdParamSchema }), async (req, res, next) => {
  try {
    const result = await deleteAgentReminder(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, result, 'Follow-up reminder deleted');
  } catch (error) {
    next(error);
  }
});

export default router;
