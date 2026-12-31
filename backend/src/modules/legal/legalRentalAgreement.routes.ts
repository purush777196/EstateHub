import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createLegalRentalSchema,
  legalRentalAgreementService,
  rentalLegalParamsSchema,
  updateLegalRentalStatusSchema,
  type CreateLegalRentalInput,
  type UpdateLegalRentalStatusInput,
} from './legalRentalAgreement.service.js';

const legalRentalAgreementRouter = Router();

legalRentalAgreementRouter.use(requireAuth);

legalRentalAgreementRouter.post(
  '/',
  requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'),
  validate({ body: createLegalRentalSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const created = await legalRentalAgreementService.createDraft(
        authUser.id,
        authUser.role,
        req.body as CreateLegalRentalInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Rental agreement draft created', 201);
    } catch (err) {
      next(err);
    }
  },
);

legalRentalAgreementRouter.get(
  '/:id',
  validate({ params: rentalLegalParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const data = await legalRentalAgreementService.getLatest(
        String(req.params.id),
        authUser.id,
        authUser.role,
      );
      return sendSuccess(res, data, 'Rental agreement retrieved');
    } catch (err) {
      next(err);
    }
  },
);

legalRentalAgreementRouter.patch(
  '/:id/status',
  requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'),
  validate({ params: rentalLegalParamsSchema, body: updateLegalRentalStatusSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const updated = await legalRentalAgreementService.updateStatus(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as UpdateLegalRentalStatusInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Rental agreement status updated');
    } catch (err) {
      next(err);
    }
  },
);

export default legalRentalAgreementRouter;
