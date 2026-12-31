import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createAgentLead,
  deleteAgentLead,
  leadIdParamSchema,
  leadSchema,
  leadStageSchema,
  leadUpdateSchema,
  listAgentLeads,
  updateAgentLead,
} from './agentLeads.service.js';

const router = Router();
router.use(requireAuth, requireRole('AGENT'));

router.get('/', async (req, res, next) => {
  try {
    const leads = await listAgentLeads((req as RequestWithMeta).user!.id);
    sendSuccess(res, leads, 'Agent leads retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: leadSchema }), async (req, res, next) => {
  try {
    const lead = await createAgentLead((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, lead, 'Lead created', 201);
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id',
  validate({ params: leadIdParamSchema, body: leadUpdateSchema }),
  async (req, res, next) => {
    try {
      const lead = await updateAgentLead(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, lead, 'Lead updated');
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/:id/stage',
  validate({ params: leadIdParamSchema, body: leadStageSchema }),
  async (req, res, next) => {
    try {
      const lead = await updateAgentLead(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        { stage: req.body.stage },
      );
      sendSuccess(res, lead, 'Lead stage updated');
    } catch (error) {
      next(error);
    }
  },
);

router.delete('/:id', validate({ params: leadIdParamSchema }), async (req, res, next) => {
  try {
    const result = await deleteAgentLead(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, result, 'Lead deleted');
  } catch (error) {
    next(error);
  }
});

export default router;
