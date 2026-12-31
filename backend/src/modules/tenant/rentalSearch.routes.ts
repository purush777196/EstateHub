import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import {
  rentalSearchQuerySchema,
  rentalSearchService,
  type RentalSearchQuery,
} from './rentalSearch.service.js';

const rentalIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid rental property ID'),
});

const rentalSearchRouter = Router();

rentalSearchRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

rentalSearchRouter.get(
  '/',
  validate({ query: rentalSearchQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as unknown as RentalSearchQuery;
      const { items, pagination } = await rentalSearchService.searchAvailableRentals(query);
      return sendPaginated(res, items, pagination);
    } catch (err) {
      next(err);
    }
  },
);

rentalSearchRouter.get(
  '/:id',
  validate({ params: rentalIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params as z.infer<typeof rentalIdParamsSchema>;
      const rental = await rentalSearchService.getAvailableRentalById(id);
      return sendSuccess(res, rental, 'Rental property retrieved successfully');
    } catch (err) {
      next(err);
    }
  },
);

export default rentalSearchRouter;
