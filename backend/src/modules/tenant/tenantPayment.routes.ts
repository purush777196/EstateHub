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
import {
  buildRentReceiptPdfBuffer,
  tenantPaymentService,
} from './tenantPayment.service.js';

export const paymentIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid rent payment ID'),
});

export const initiateRentPaymentSchema = z.object({
  agreementId: z.string().trim().uuid('Valid rental agreement ID is required'),
  billingMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Billing month must be in YYYY-MM format'),
  paymentMethod: z.enum(['UPI', 'CARD', 'NETBANKING']),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, 'Idempotency key must be at least 8 characters')
    .max(120, 'Idempotency key cannot exceed 120 characters'),
});

export const receiptQuerySchema = z.object({
  format: z.enum(['json', 'pdf']).optional(),
});

const tenantPaymentRouter = Router();

tenantPaymentRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceTenantAccount = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return tenantPaymentService.findOwnerUserId(targetUserId);
});

const enforcePaymentOwner = requireOwnership(async (req) => {
  return tenantPaymentService.findPaymentTenantId(String(req.params.id));
});

tenantPaymentRouter.get(
  '/',
  enforceTenantAccount,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const result = await tenantPaymentService.listTenantPayments(authUser.id);
      return sendSuccess(res, result, 'Rent payments retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

tenantPaymentRouter.post(
  '/initiate',
  enforceTenantAccount,
  validate({ body: initiateRentPaymentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as z.infer<typeof initiateRentPaymentSchema>;
      const result = await tenantPaymentService.initiateRentPayment(
        authUser.id,
        authUser.role,
        body,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        result,
        result.reused
          ? 'Existing rent payment initiation returned'
          : 'Sandbox rent payment initiated successfully',
        result.reused ? 200 : 201,
      );
    } catch (err) {
      next(err);
    }
  },
);

tenantPaymentRouter.get(
  '/:id',
  validate({ params: paymentIdParamsSchema }),
  enforcePaymentOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payment = await tenantPaymentService.getRentPaymentById(
        String(req.params.id),
      );
      return sendSuccess(res, payment, 'Rent payment details retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

tenantPaymentRouter.get(
  '/:id/receipt',
  validate({ params: paymentIdParamsSchema, query: receiptQuerySchema }),
  enforcePaymentOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as z.infer<typeof receiptQuerySchema>;
      const receipt = await tenantPaymentService.getPaymentReceipt(
        String(req.params.id),
      );

      if (query.format === 'pdf') {
        const pdfBuffer = buildRentReceiptPdfBuffer(receipt);
        const safeFileName = `${receipt.receiptNumber.replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${safeFileName}"`,
        );
        res.setHeader('Cache-Control', 'private, no-store');
        return res.status(200).send(pdfBuffer);
      }

      return sendSuccess(
        res,
        receipt,
        'Rent payment receipt retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

export default tenantPaymentRouter;
