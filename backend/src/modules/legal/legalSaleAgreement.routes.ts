import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createSaleAgreementSchema,
  legalSaleAgreementService,
  saleAgreementParamsSchema,
  updateSaleAgreementStatusSchema,
  type CreateSaleAgreementInput,
  type UpdateSaleAgreementStatusInput,
} from './legalSaleAgreement.service.js';

const legalSaleAgreementRouter = Router();

legalSaleAgreementRouter.use(requireAuth);

legalSaleAgreementRouter.post(
  '/',
  requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'),
  validate({ body: createSaleAgreementSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const created = await legalSaleAgreementService.createDraft(
        authUser.id,
        authUser.role,
        req.body as CreateSaleAgreementInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, created, 'Sale agreement draft created', 201);
    } catch (err) {
      next(err);
    }
  },
);

legalSaleAgreementRouter.get(
  '/:id',
  validate({ params: saleAgreementParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const data = await legalSaleAgreementService.getLatest(
        String(req.params.id),
        authUser.id,
        authUser.role,
      );
      return sendSuccess(res, data, 'Sale agreement retrieved');
    } catch (err) {
      next(err);
    }
  },
);

legalSaleAgreementRouter.patch(
  '/:id/status',
  requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'),
  validate({ params: saleAgreementParamsSchema, body: updateSaleAgreementStatusSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const updated = await legalSaleAgreementService.updateStatus(
        String(req.params.id),
        authUser.id,
        authUser.role,
        req.body as UpdateSaleAgreementStatusInput,
        reqMeta.requestId,
      );
      return sendSuccess(res, updated, 'Sale agreement status updated');
    } catch (err) {
      next(err);
    }
  },
);

export default legalSaleAgreementRouter;
