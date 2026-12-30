import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { editProperty, propertyHistory, editSchema } from './propertyEdit.service.js';

// Mounted after requireAuth and requireRole('SELLER') on the seller properties router.
const router = Router();
const params = z.object({ id: z.string().uuid() });

router.patch('/:id', validate({ params, body: editSchema }), async (req, res, next) => {
  try {
    const { user, requestId } = req as RequestWithMeta;
    const result = await editProperty(user!.id, String(req.params.id), req.body, requestId);
    sendSuccess(res, result, 'Property updated');
  } catch (error) {
    next(error);
  }
});

router.get('/:id/history', validate({ params }), async (req, res, next) => {
  try {
    const result = await propertyHistory((req as RequestWithMeta).user!.id, String(req.params.id));
    sendSuccess(res, result, 'Property history retrieved');
  } catch (error) {
    next(error);
  }
});

export default router;
