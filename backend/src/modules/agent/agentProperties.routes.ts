import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  agentPropertyQuerySchema,
  getAssignedProperty,
  listAssignedProperties,
  propertyIdParamSchema,
} from './agentProperties.service.js';

const router = Router();
router.use(requireAuth, requireRole('AGENT'));

router.get('/', validate({ query: agentPropertyQuerySchema }), async (req, res, next) => {
  try {
    const properties = await listAssignedProperties(
      (req as RequestWithMeta).user!.id,
      req.query as { search?: string; status?: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'PUBLISHED' | 'SOLD' | 'RENTED' | 'ARCHIVED' },
    );
    sendSuccess(res, properties, 'Assigned properties retrieved');
  } catch (error) {
    next(error);
  }
});

router.get('/:id', validate({ params: propertyIdParamSchema }), async (req, res, next) => {
  try {
    const property = await getAssignedProperty(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, property, 'Assigned property retrieved');
  } catch (error) {
    next(error);
  }
});

export default router;
