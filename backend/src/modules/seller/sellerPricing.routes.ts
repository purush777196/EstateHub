import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { priceHistory, pricingSchema, updatePricing } from './sellerPricing.service.js';

// The parent seller properties router authenticates the seller.
const router = Router();
const params = z.object({ id: z.string().uuid() });

router.patch('/:id/price', validate({ params, body: pricingSchema }), async (req, res, next) => {
  try {
    const { user, requestId } = req as RequestWithMeta;
    const item = await updatePricing(user!.id, String(req.params.id), req.body, requestId);
    sendSuccess(res, item, 'Pricing saved');
  } catch (error) {
    next(error);
  }
});

router.get('/:id/price-history', validate({ params }), async (req, res, next) => {
  try {
    const entries = await priceHistory((req as RequestWithMeta).user!.id, String(req.params.id));
    sendSuccess(res, entries, 'Price history retrieved');
  } catch (error) {
    next(error);
  }
});

export default router;
