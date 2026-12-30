import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { propertySchema } from './propertyValidation.js';
import { createDraft, listProperties } from './sellerProperty.service.js';
import propertyEditRouter from './propertyEdit.routes.js';
import propertyArchiveRouter from './propertyArchive.routes.js';
import propertyMediaRouter from './propertyMedia.routes.js';
import sellerPricingRouter from './sellerPricing.routes.js';
import listingApprovalRouter from './listingApproval.routes.js';

const router = Router();
router.use(requireAuth, requireRole('SELLER'));
router.use(propertyEditRouter);
router.use(propertyArchiveRouter);
router.use(propertyMediaRouter);
router.use(sellerPricingRouter);
router.use(listingApprovalRouter);

router.get('/', async (req, res, next) => {
  try {
    const properties = await listProperties((req as RequestWithMeta).user!.id, req.query.includeArchived === 'true');
    sendSuccess(res, properties, 'Seller properties retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: propertySchema }), async (req, res, next) => {
  try {
    const draft = await createDraft((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, draft, 'Property saved as draft', 201);
  } catch (error) {
    next(error);
  }
});

export default router;
