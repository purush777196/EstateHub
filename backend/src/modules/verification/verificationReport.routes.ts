import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  verificationAuditQuerySchema,
  verificationReportQuerySchema,
  verificationReportService,
  type VerificationAuditQuery,
  type VerificationReportQuery,
} from './verificationReport.service.js';

const verificationReportRouter = Router();

verificationReportRouter.use(requireAuth, requireRole('VERIFICATION_OFFICER', 'SUPER_ADMIN'));

verificationReportRouter.get(
  '/summary',
  validate({ query: verificationReportQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const report = await verificationReportService.getSummary(
        authUser.id,
        authUser.role,
        req.query as unknown as VerificationReportQuery,
      );
      return sendSuccess(res, report, 'Verification summary report generated');
    } catch (err) {
      next(err);
    }
  },
);

verificationReportRouter.get(
  '/audit',
  validate({ query: verificationAuditQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const history = await verificationReportService.getAuditHistory(
        authUser.id,
        authUser.role,
        req.query as unknown as VerificationAuditQuery,
      );
      return sendSuccess(res, history, 'Verification audit history retrieved');
    } catch (err) {
      next(err);
    }
  },
);

export default verificationReportRouter;
