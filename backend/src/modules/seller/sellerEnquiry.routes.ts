import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { enquiryIdParamsSchema as params, listEnquiriesQuerySchema } from '../buyer/enquiries.routes.js';
import { getSellerEnquiry, listSellerEnquiries, updateSellerEnquiry } from './sellerEnquiry.service.js';

const router = Router();
router.use(requireAuth, requireRole('SELLER'));
const reply = z.object({ message: z.string().trim().min(1, 'Enter a reply').max(2000) }).strict();

router.get('/', validate({ query: listEnquiriesQuerySchema }), async (req, res, next) => {
  try {
    const items = await listSellerEnquiries((req as RequestWithMeta).user!.id,
      req.query as z.infer<typeof listEnquiriesQuerySchema>);
    sendSuccess(res, items, 'Seller enquiries retrieved');
  } catch (error) { next(error); }
});

router.get('/:id', validate({ params }), async (req, res, next) => {
  try {
    const item = await getSellerEnquiry((req as RequestWithMeta).user!.id, String(req.params.id));
    sendSuccess(res, item, 'Enquiry retrieved');
  } catch (error) { next(error); }
});

router.post('/:id/reply', validate({ params, body: reply }), async (req, res, next) => {
  try {
    const { user, requestId } = req as RequestWithMeta;
    const item = await updateSellerEnquiry(user!.id, String(req.params.id),
      { kind: 'reply', message: req.body.message }, requestId);
    sendSuccess(res, item, 'Reply sent', 201);
  } catch (error) { next(error); }
});

router.patch('/:id/close', validate({ params, body: z.object({}).strict().optional() }), async (req, res, next) => {
  try {
    const { user, requestId } = req as RequestWithMeta;
    const item = await updateSellerEnquiry(user!.id, String(req.params.id), { kind: 'close' }, requestId);
    sendSuccess(res, item, 'Enquiry closed');
  } catch (error) { next(error); }
});

export default router;
