import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  getOwnerTenantHistory,
  listOwnerTenants,
  tenantIdParamSchema,
  tenantQuerySchema,
} from './ownerTenants.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', validate({ query: tenantQuerySchema }), async (req, res, next) => {
  try {
    const tenants = await listOwnerTenants(
      (req as RequestWithMeta).user!.id,
      req.query as Record<string, string>,
    );
    sendSuccess(res, tenants, 'Owner tenant directory retrieved');
  } catch (error) {
    next(error);
  }
});

router.get('/:tenantId/history', validate({ params: tenantIdParamSchema }), async (req, res, next) => {
  try {
    const history = await getOwnerTenantHistory(
      (req as RequestWithMeta).user!.id,
      req.params.tenantId as string,
    );
    sendSuccess(res, history, 'Tenant history retrieved');
  } catch (error) {
    next(error);
  }
});

export default router;
