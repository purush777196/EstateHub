import { RentalAgreementStatus } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  requireAuth,
  requireOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { tenantAgreementService } from './tenantAgreement.service.js';

export const agreementIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid rental agreement ID'),
});

export const listAgreementsQuerySchema = z.object({
  status: z.nativeEnum(RentalAgreementStatus).optional(),
  search: z.string().trim().max(150).optional(),
});

const tenantAgreementRouter = Router();

tenantAgreementRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceTenantAccount = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return tenantAgreementService.findOwnerUserId(targetUserId);
});

const enforceAgreementOwner = requireOwnership(async (req) => {
  return tenantAgreementService.findAgreementTenantId(String(req.params.id));
});

tenantAgreementRouter.get(
  '/',
  enforceTenantAccount,
  validate({ query: listAgreementsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const query = req.query as z.infer<typeof listAgreementsQuerySchema>;
      const result = await tenantAgreementService.listTenantAgreements(
        authUser.id,
        query,
      );
      return sendSuccess(
        res,
        result,
        'Rental agreements retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

tenantAgreementRouter.get(
  '/:id',
  validate({ params: agreementIdParamsSchema }),
  enforceAgreementOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const agreement = await tenantAgreementService.getTenantAgreementById(
        String(req.params.id),
      );
      return sendSuccess(
        res,
        agreement,
        'Rental agreement details retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

tenantAgreementRouter.get(
  '/:id/download',
  validate({ params: agreementIdParamsSchema }),
  enforceAgreementOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const payload = await tenantAgreementService.getAuthorizedAgreementDownload(
        String(req.params.id),
        authUser.id,
        authUser.role,
        reqMeta.requestId,
      );

      if (payload.type === 'redirect') {
        return res.redirect(302, payload.url);
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${payload.fileName}"`,
      );
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).send(payload.buffer);
    } catch (err) {
      next(err);
    }
  },
);

export default tenantAgreementRouter;
