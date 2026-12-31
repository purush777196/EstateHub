import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { getAgentAnalytics } from './agentAnalytics.service.js';

const router = Router();
router.use(requireAuth, requireRole('AGENT'));

router.get('/', async (req, res, next) => {
  try {
    const data = await getAgentAnalytics((req as RequestWithMeta).user!.id);
    sendSuccess(res, data, 'Agent commission and performance analytics retrieved');
  } catch (error) {
    next(error);
  }
});

export default router;
