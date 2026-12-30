import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { salesHistory, sellerAnalytics, type ReportRange } from './sellerAnalytics.service.js';

const router = Router();
const date = z.string().date().optional();
const query = z.object({ from: date, to: date }).strict()
  .refine(({ from, to }) => !from || !to || from <= to, 'Start date must not follow end date');

for (const path of ['/sales-history', '/analytics', '/analytics/performance']) {
  router.get(path, requireAuth, requireRole('SELLER'), validate({ query }), async (req, res, next) => {
    try {
      const sellerId = (req as RequestWithMeta).user!.id;
      const range = req.query as ReportRange;
      if (path === '/sales-history') {
        return sendSuccess(res, await salesHistory(sellerId, range), 'Completed sales retrieved');
      }
      const report = await sellerAnalytics(sellerId, range);
      return sendSuccess(res, path === '/analytics' ? report : { items: report.performance }, 'Seller analytics retrieved');
    } catch (error) {
      next(error);
    }
  });
}

export default router;
