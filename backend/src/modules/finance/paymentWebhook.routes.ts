import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  paymentStatusParamsSchema,
  paymentWebhookService,
  webhookPayloadSchema,
  type WebhookPayloadInput,
} from './paymentWebhook.service.js';

const paymentWebhookRouter = Router();

paymentWebhookRouter.post(
  '/webhook',
  validate({ body: webhookPayloadSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const signature = req.header('x-payment-signature');
      const result = await paymentWebhookService.processWebhook(
        req.body as WebhookPayloadInput,
        signature,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        result,
        result.duplicate ? 'Duplicate webhook event ignored' : 'Webhook processed successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

paymentWebhookRouter.get(
  '/:transactionId/status',
  requireAuth,
  requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'),
  validate({ params: paymentStatusParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const status = await paymentWebhookService.getStatus(String(req.params.transactionId));
      return sendSuccess(res, status, 'Payment status retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default paymentWebhookRouter;
