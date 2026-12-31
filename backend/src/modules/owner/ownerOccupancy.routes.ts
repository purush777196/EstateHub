import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  getPropertyOccupancy,
  listOwnerOccupancy,
  occupancyUpdateSchema,
  propertyIdParamSchema,
  updatePropertyOccupancy,
} from './ownerOccupancy.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', async (req, res, next) => {
  try {
    const data = await listOwnerOccupancy((req as RequestWithMeta).user!.id);
    sendSuccess(res, data, 'Owner property occupancy retrieved');
  } catch (error) {
    next(error);
  }
});

router.get('/:id', validate({ params: propertyIdParamSchema }), async (req, res, next) => {
  try {
    const data = await getPropertyOccupancy(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, data, 'Property occupancy retrieved');
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id',
  validate({ params: propertyIdParamSchema, body: occupancyUpdateSchema }),
  async (req, res, next) => {
    try {
      const data = await updatePropertyOccupancy(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body.occupancyStatus,
      );
      sendSuccess(res, data, 'Property occupancy updated');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
