import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createProjectUnit,
  deleteProjectUnit,
  listProjectUnits,
  unitItemParamsSchema,
  unitParamsSchema,
  unitSchema,
  unitUpdateSchema,
  updateProjectUnit,
} from './builderUnits.service.js';

const router = Router({ mergeParams: true });
router.use(requireAuth, requireRole('BUILDER'));

router.get('/', validate({ params: unitParamsSchema }), async (req, res, next) => {
  try {
    const units = await listProjectUnits(
      (req as RequestWithMeta).user!.id,
      req.params.projectId as string,
    );
    sendSuccess(res, units, 'Project units retrieved');
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  validate({ params: unitParamsSchema, body: unitSchema }),
  async (req, res, next) => {
    try {
      const unit = await createProjectUnit(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.body,
      );
      sendSuccess(res, unit, 'Apartment unit created', 201);
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/:unitId',
  validate({ params: unitItemParamsSchema, body: unitUpdateSchema }),
  async (req, res, next) => {
    try {
      const unit = await updateProjectUnit(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.params.unitId as string,
        req.body,
      );
      sendSuccess(res, unit, 'Apartment unit updated');
    } catch (error) {
      next(error);
    }
  },
);

router.delete(
  '/:unitId',
  validate({ params: unitItemParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await deleteProjectUnit(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.params.unitId as string,
      );
      sendSuccess(res, result, 'Apartment unit deleted');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
