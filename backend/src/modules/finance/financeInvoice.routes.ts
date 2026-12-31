import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  financeInvoiceService,
  invoiceTransactionParamsSchema,
} from './financeInvoice.service.js';

const financeInvoiceRouter = Router();

financeInvoiceRouter.use(requireAuth);

financeInvoiceRouter.post(
  '/:transactionId',
  validate({ params: invoiceTransactionParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const result = await financeInvoiceService.generateInvoice(
        String(req.params.transactionId),
        authUser.id,
        authUser.role,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        result.invoice,
        result.reused ? 'Existing invoice returned' : 'Invoice generated successfully',
        result.reused ? 200 : 201,
      );
    } catch (err) {
      next(err);
    }
  },
);

financeInvoiceRouter.get(
  '/:transactionId/download',
  validate({ params: invoiceTransactionParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const file = await financeInvoiceService.formatInvoiceDownload(
        String(req.params.transactionId),
        authUser.id,
        authUser.role,
      );
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(file.content);
    } catch (err) {
      next(err);
    }
  },
);

export default financeInvoiceRouter;
