import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  createOwnerProperty,
  deleteOwnerProperty,
  getOwnerProperty,
  listOwnerProperties,
  ownerPropertySchema,
  ownerPropertyUpdateSchema,
  propertyIdParamSchema,
  updateOwnerProperty,
} from './ownerPortfolio.service.js';

const router = Router();
router.use(requireAuth, requireRole('PROPERTY_OWNER'));

router.get('/', async (req, res, next) => {
  try {
    const properties = await listOwnerProperties(
      (req as RequestWithMeta).user!.id,
      req.query.includeArchived === 'true',
    );
    sendSuccess(res, properties, 'Owner rental properties retrieved');
  } catch (error) {
    next(error);
  }
});

router.post('/', validate({ body: ownerPropertySchema }), async (req, res, next) => {
  try {
    const property = await createOwnerProperty((req as RequestWithMeta).user!.id, req.body);
    sendSuccess(res, property, 'Rental property created', 201);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', validate({ params: propertyIdParamSchema }), async (req, res, next) => {
  try {
    const property = await getOwnerProperty(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, property, 'Rental property retrieved');
  } catch (error) {
    next(error);
  }
});

router.put(
  '/:id',
  validate({ params: propertyIdParamSchema, body: ownerPropertySchema }),
  async (req, res, next) => {
    try {
      const property = await updateOwnerProperty(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, property, 'Rental property updated');
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  '/:id',
  validate({ params: propertyIdParamSchema, body: ownerPropertyUpdateSchema }),
  async (req, res, next) => {
    try {
      const property = await updateOwnerProperty(
        (req as RequestWithMeta).user!.id,
        req.params.id as string,
        req.body,
      );
      sendSuccess(res, property, 'Rental property updated');
    } catch (error) {
      next(error);
    }
  },
);

router.delete('/:id', validate({ params: propertyIdParamSchema }), async (req, res, next) => {
  try {
    const result = await deleteOwnerProperty(
      (req as RequestWithMeta).user!.id,
      req.params.id as string,
    );
    sendSuccess(res, result, 'Rental property deleted');
  } catch (error) {
    next(error);
  }
});

export default router;
