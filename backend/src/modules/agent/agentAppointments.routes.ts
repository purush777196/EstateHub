import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  appointmentIdParamSchema,
  appointmentSchema,
  appointmentUpdateSchema,
  cancelAgentAppointment,
  createAgentAppointment,
  listAgentAppointments,
  updateAgentAppointment,
} from './agentAppointments.service.js';

const router = Router();
router.use(requireAuth, requireRole('AGENT'));

router.get('/', async (req, res, next) => {
  try {
    const data = await listAgentAppointments((req as RequestWithMeta).user!.id);
    sendSuccess(res, data, 'Agent appointments retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: appointmentSchema }), async (req, res, next) => {
  try {
    const appointment = await createAgentAppointment((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, appointment, 'Appointment scheduled', 201);
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id',
  validate({ params: appointmentIdParamSchema, body: appointmentUpdateSchema }),
  async (req, res, next) => {
    try {
      const appointment = await updateAgentAppointment(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, appointment, 'Appointment updated');
    } catch (error) {
      next(error);
    }
  },
);

router.patch('/:id/cancel', validate({ params: appointmentIdParamSchema }), async (req, res, next) => {
  try {
    const appointment = await cancelAgentAppointment(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, appointment, 'Appointment cancelled');
  } catch (error) {
    next(error);
  }
});

export default router;
