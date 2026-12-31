import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  inspectionParamsSchema,
  scheduleInspectionSchema,
  verificationInspectionService,
  type ScheduleInspectionInput,
} from './verificationInspection.service.js';

const verificationInspectionRouter = Router();

verificationInspectionRouter.use(requireAuth, requireRole('VERIFICATION_OFFICER', 'SUPER_ADMIN'));

verificationInspectionRouter.post(
  '/:id/inspections',
  validate({ params: inspectionParamsSchema, body: scheduleInspectionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const scheduled = await verificationInspectionService.scheduleInspection(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as ScheduleInspectionInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, scheduled, 'Property inspection scheduled', 201);
    } catch (err) {
      next(err);
    }
  },
);

verificationInspectionRouter.get(
  '/:id/inspections',
  validate({ params: inspectionParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const items = await verificationInspectionService.listInspections(String(req.params.id));
      return sendSuccess(res, items, 'Property inspections retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationInspectionRouter;
