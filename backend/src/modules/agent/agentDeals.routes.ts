import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createAgentDeal,
  dealIdParamSchema,
  dealSchema,
  dealUpdateSchema,
  getAgentDealHistory,
  listAgentDeals,
  updateAgentDeal,
} from './agentDeals.service.js';

const router = Router();
router.use(requireAuth, requireRole('AGENT'));

router.get('/', async (req, res, next) => {
  try {
    const deals = await listAgentDeals((req as RequestWithMeta).user!.id);
    sendSuccess(res, deals, 'Agent deals retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: dealSchema }), async (req, res, next) => {
  try {
    const deal = await createAgentDeal((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, deal, 'Deal created', 201);
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id',
  validate({ params: dealIdParamSchema, body: dealUpdateSchema }),
  async (req, res, next) => {
    try {
      const deal = await updateAgentDeal(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, deal, 'Deal updated');
    } catch (error) {
      next(error);
    }
  },
);

router.get('/:id/history', validate({ params: dealIdParamSchema }), async (req, res, next) => {
  try {
    const history = await getAgentDealHistory(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, history, 'Deal negotiation history retrieved');
  } catch (error) {
    next(error);
  }
});

export default router;
