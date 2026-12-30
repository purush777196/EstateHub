import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { changeProperty } from './propertyArchive.service.js';

// Inherits authentication and seller role checks from sellerPropertyRouter.
const router = Router();
const check = validate({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({}).strict().optional(),
});

function handle(action: 'archive' | 'restore' | 'delete', message: string): RequestHandler {
  return async (req, res, next) => {
    try {
      const { user, requestId } = req as RequestWithMeta;
      const result = await changeProperty(user!.id, String(req.params.id), action, requestId);
      sendSuccess(res, result, message);
    } catch (error) {
      next(error);
    }
  };
}

router.patch('/:id/archive', check, handle('archive', 'Property archived'));
router.patch('/:id/restore', check, handle('restore', 'Property restored as draft'));
router.delete('/:id', check, handle('delete', 'Draft deleted'));

export default router;
