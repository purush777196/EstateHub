import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { propertySchema } from './propertyValidation.js';
import { listOffers, listVisits, respondOffer, respondVisit } from './sellerNegotiation.service.js';

const router = Router();
router.use(['/offers', '/visits'], requireAuth, requireRole('SELLER'));
const params = z.object({ id: z.string().uuid() });
const message = z.string().trim().min(1).max(2000);
const decision = z.object({ action: z.enum(['ACCEPT', 'REJECT']), message: message.optional() }).strict();
const counter = z.object({ counterAmount: propertySchema.shape.price, message }).strict();
const visit = z.object({ action: z.enum(['CONFIRM', 'REJECT', 'COMPLETE']) }).strict();

function handle(run: (req: RequestWithMeta, userId: string) => Promise<unknown>, message: string): RequestHandler {
  return async (req, res, next) => {
    try {
      const request = req as RequestWithMeta;
      sendSuccess(res, await run(request, request.user!.id), message);
    } catch (error) { next(error); }
  };
}

router.get('/offers', handle((_, user) => listOffers(user), 'Offers retrieved'));
router.get('/visits', handle((_, user) => listVisits(user), 'Visits retrieved'));
router.patch('/offers/:id/respond', validate({ params, body: decision }),
  handle((req, user) => respondOffer(user, String(req.params.id), req.body), 'Offer decision saved'));
router.post('/offers/:id/counter', validate({ params, body: counter }),
  handle((req, user) => respondOffer(user, String(req.params.id), { ...req.body, action: 'COUNTER' }), 'Counteroffer sent'));
router.patch('/visits/:id/respond', validate({ params, body: visit }),
  handle((req, user) => respondVisit(user, String(req.params.id), req.body.action, req.requestId), 'Visit decision saved'));

export default router;
