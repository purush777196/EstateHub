import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  enquiryIdParamSchema,
  enquiryQuerySchema,
  enquiryUpdateSchema,
  listBuilderEnquiries,
  updateBuilderEnquiry,
} from './builderEnquiries.service.js';

const router = Router();
router.use(requireAuth, requireRole('BUILDER'));

router.get('/', validate({ query: enquiryQuerySchema }), async (req, res, next) => {
  try {
    const enquiries = await listBuilderEnquiries(
      (req as RequestWithMeta).user!.id,
      req.query as { search?: string; status?: 'NEW' | 'CONTACTED' | 'RESOLVED' },
    );
    sendSuccess(res, enquiries, 'Builder project enquiries retrieved');
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/:id',
  validate({ params: enquiryIdParamSchema, body: enquiryUpdateSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateBuilderEnquiry(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, updated, 'Enquiry updated');
    } catch (error) {
      next(error);
    }
  },
);

export default router;
