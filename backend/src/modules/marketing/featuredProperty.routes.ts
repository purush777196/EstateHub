import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  featuredPropertyService,
  type UpdateFeaturedPropertyInput,
} from './featuredProperty.service.js';

export const featuredSlotIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid featured property listing ID'),
});

export const listFeaturedPropertiesQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'SCHEDULED', 'EXPIRED']).optional(),
  search: z.string().trim().max(120).optional(),
  includeExpired: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createFeaturedPropertySchema = z
  .object({
    propertyId: z.string().trim().uuid('Invalid property ID'),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be in YYYY-MM-DD format'),
    priority: z.coerce
      .number({ invalid_type_error: 'Display priority must be a valid integer' })
      .int('Display priority must be a whole number')
      .min(1, 'Display priority must be at least 1')
      .max(100, 'Display priority cannot exceed 100')
      .default(1),
    note: z.string().trim().max(240).optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Expiry date must be on or after the start date',
    path: ['endDate'],
  });

export const updateFeaturedPropertySchema = z
  .object({
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format')
      .optional(),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be in YYYY-MM-DD format')
      .optional(),
    priority: z.coerce
      .number({ invalid_type_error: 'Display priority must be a valid integer' })
      .int('Display priority must be a whole number')
      .min(1, 'Display priority must be at least 1')
      .max(100, 'Display priority cannot exceed 100')
      .optional(),
    note: z.string().trim().max(240).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one featured property field to update',
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'Expiry date must be on or after the start date',
      path: ['endDate'],
    },
  );

const featuredPropertyRouter = Router();

featuredPropertyRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

featuredPropertyRouter.get(
  '/',
  validate({ query: listFeaturedPropertiesQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as {
        status?: 'ACTIVE' | 'SCHEDULED' | 'EXPIRED';
        search?: string;
        includeExpired?: boolean;
      };
      const result = await featuredPropertyService.listFeaturedProperties(query);
      return sendSuccess(res, result, 'Featured properties fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

featuredPropertyRouter.post(
  '/',
  validate({ body: createFeaturedPropertySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const created = await featuredPropertyService.createFeaturedProperty(
        authReq.user!.id,
        authReq.user!.role,
        req.body,
      );
      return sendSuccess(
        res,
        created,
        'Property added to featured listings',
        201,
      );
    } catch (error) {
      return next(error);
    }
  },
);

featuredPropertyRouter.patch(
  '/:id',
  validate({
    params: featuredSlotIdParamsSchema,
    body: updateFeaturedPropertySchema,
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const updated = await featuredPropertyService.updateFeaturedProperty(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
        req.body as UpdateFeaturedPropertyInput,
      );
      return sendSuccess(
        res,
        updated,
        'Featured property schedule updated',
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

featuredPropertyRouter.delete(
  '/:id',
  validate({ params: featuredSlotIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const removed = await featuredPropertyService.removeFeaturedProperty(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
      );
      return sendSuccess(
        res,
        removed,
        'Property removed from featured listings',
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

export default featuredPropertyRouter;
