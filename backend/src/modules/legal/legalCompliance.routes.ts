import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  complianceParamsSchema,
  legalComplianceService,
  saveComplianceSchema,
  type SaveComplianceInput,
} from './legalCompliance.service.js';

const legalComplianceRouter = Router();

legalComplianceRouter.use(requireAuth, requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'));

legalComplianceRouter.put(
  '/:propertyId',
  validate({ params: complianceParamsSchema, body: saveComplianceSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const saved = await legalComplianceService.saveChecklist(
        String(req.params.propertyId),
        authUser.id,
        authUser.role,
        req.body as SaveComplianceInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, saved, 'Property compliance checklist saved');
    } catch (err) {
      next(err);
    }
  },
);

legalComplianceRouter.get(
  '/:propertyId',
  validate({ params: complianceParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await legalComplianceService.getLatest(String(req.params.propertyId));
      return sendSuccess(res, data, 'Property compliance checklist retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default legalComplianceRouter;
