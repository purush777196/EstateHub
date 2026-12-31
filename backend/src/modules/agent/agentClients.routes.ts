import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  clientIdParamSchema,
  clientPreferencesSchema,
  clientQuerySchema,
  clientSchema,
  clientUpdateSchema,
  createAgentClient,
  deleteAgentClient,
  listAgentClients,
  updateAgentClient,
  updateClientPreferences,
} from './agentClients.service.js';

const router = Router();
router.use(requireAuth, requireRole('AGENT'));

router.get('/', validate({ query: clientQuerySchema }), async (req, res, next) => {
  try {
    const clients = await listAgentClients(
      (req as RequestWithMeta).user!.id,
      req.query.search as string | undefined,
    );
    sendSuccess(res, clients, 'Agent clients retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: clientSchema }), async (req, res, next) => {
  try {
    const client = await createAgentClient((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, client, 'Client created', 201);
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id',
  validate({ params: clientIdParamSchema, body: clientUpdateSchema }),
  async (req, res, next) => {
    try {
      const client = await updateAgentClient(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, client, 'Client updated');
    } catch (error) {
      next(error);
    }
  },
);

router.put(
  '/:id/preferences',
  validate({ params: clientIdParamSchema, body: clientPreferencesSchema }),
  async (req, res, next) => {
    try {
      const client = await updateClientPreferences(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, client, 'Client property preferences saved');
    } catch (error) {
      next(error);
    }
  },
);

router.delete('/:id/preferences', validate({ params: clientIdParamSchema }), async (req, res, next) => {
  try {
    const client = await updateClientPreferences(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
      null,
    );
    sendSuccess(res, client, 'Client property preferences removed');
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', validate({ params: clientIdParamSchema }), async (req, res, next) => {
  try {
    const result = await deleteAgentClient(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, result, 'Client deleted');
  } catch (error) {
    next(error);
  }
});

export default router;
