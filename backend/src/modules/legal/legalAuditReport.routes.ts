import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  legalAuditQuerySchema,
  legalAuditReportService,
  type LegalAuditQuery,
} from './legalAuditReport.service.js';

const legalAuditReportRouter = Router();

legalAuditReportRouter.use(requireAuth, requireRole('LEGAL_OFFICER', 'SUPER_ADMIN'));

legalAuditReportRouter.get(
  '/audit',
  validate({ query: legalAuditQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const data = await legalAuditReportService.getAuditEvents(
        authUser.id,
        authUser.role,
        req.query as unknown as LegalAuditQuery,
      );
      return sendSuccess(res, data, 'Legal audit history retrieved');
    } catch (err) {
      next(err);
    }
  },
);

legalAuditReportRouter.get(
  '/export',
  validate({ query: legalAuditQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const file = await legalAuditReportService.exportCsv(
        authUser.id,
        authUser.role,
        req.query as unknown as LegalAuditQuery,
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(file.csv);
    } catch (err) {
      next(err);
    }
  },
);

export default legalAuditReportRouter;
