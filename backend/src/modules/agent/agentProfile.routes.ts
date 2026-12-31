import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { agentProfileSchema, getAgentProfile, updateAgentProfile } from './agentProfile.service.js';

const router = Router();
router.use(requireAuth, requireRole('AGENT'));

router.get('/', async (req, res, next) => {
  try {
    const profile = await getAgentProfile((req as RequestWithMeta).user!.id);
    sendSuccess(res, profile, 'Agent profile retrieved');
  } catch (error) {
    next(error);
  }
});

router.put('/', validate({ body: agentProfileSchema }), async (req, res, next) => {
  try {
    const profile = await updateAgentProfile((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, profile, 'Agent profile saved');
  } catch (error) {
    next(error);
  }
});

export default router;
