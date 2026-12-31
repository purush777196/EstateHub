import { Router, type NextFunction, type Request, type Response } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  financeReportQuerySchema,
  financeReportService,
  type FinanceReportQuery,
} from './financeReport.service.js';

const financeReportRouter = Router();

financeReportRouter.use(requireAuth, requireRole('FINANCE_MANAGER', 'SUPER_ADMIN'));

financeReportRouter.get(
  '/summary',
  validate({ query: financeReportQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const report = await financeReportService.getSummary(
        req.query as unknown as FinanceReportQuery,
      );
      const { rows: _rows, ...summary } = report;
      return sendSuccess(res, summary, 'Financial summary report generated');
    } catch (err) {
      next(err);
    }
  },
);

financeReportRouter.get(
  '/export',
  validate({ query: financeReportQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = await financeReportService.exportCsv(
        req.query as unknown as FinanceReportQuery,
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(file.csv);
    } catch (err) {
      next(err);
    }
  },
);

export default financeReportRouter;
