import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  assignMaintenance,
  assignMaintenanceSchema,
  listOwnerMaintenance,
  maintenanceIdParamSchema,
  updateMaintenanceStatus,
  updateMaintenanceStatusSchema,
} from './ownerMaintenance.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', async (req, res, next) => {
  try {
    const items = await listOwnerMaintenance((req as RequestWithMeta).user!.id);
    sendSuccess(res, items, 'Maintenance requests retrieved');
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id/assign',
  validate({ params: maintenanceIdParamSchema, body: assignMaintenanceSchema }),
  async (req, res, next) => {
    try {
      const updated = await assignMaintenance(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, updated, 'Maintenance request assigned');
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/:id/status',
  validate({ params: maintenanceIdParamSchema, body: updateMaintenanceStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateMaintenanceStatus(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, updated, 'Maintenance status updated');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
