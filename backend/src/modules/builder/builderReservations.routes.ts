import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  cancelProjectReservation,
  createProjectReservation,
  listProjectReservations,
  reservationItemParamsSchema,
  reservationParamsSchema,
  reservationSchema,
} from './builderReservations.service.js';

const router = Router({ mergeParams: true });
router.use(requireAuth, requireRole('BUILDER'));

router.get('/', validate({ params: reservationParamsSchema }), async (req, res, next) => {
  try {
    const data = await listProjectReservations(
      (req as RequestWithMeta).user!.id,
      req.params.projectId as string,
    );
    sendSuccess(res, data, 'Project reservations retrieved');
  } catch (error) {
    next(error);
  }
});

router.post(
  '/',
  validate({ params: reservationParamsSchema, body: reservationSchema }),
  async (req, res, next) => {
    try {
      const reservation = await createProjectReservation(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.body,
      );
      sendSuccess(res, reservation, 'Unit reserved successfully', 201);
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/:reservationId/cancel',
  validate({ params: reservationItemParamsSchema }),
  async (req, res, next) => {
    try {
      const reservation = await cancelProjectReservation(
        (req as RequestWithMeta).user!.id,
        req.params.projectId as string,
        req.params.reservationId as string,
      );
      sendSuccess(res, reservation, 'Reservation cancelled');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
