import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  promotionService,
  type UpdatePromotionInput,
} from './promotion.service.js';

export const promotionIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid promotional offer ID'),
});

export const listPromotionsQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'SCHEDULED', 'EXPIRED', 'INACTIVE']).optional(),
  search: z.string().trim().max(120).optional(),
  includeExpired: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createPromotionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Promotion title must be at least 3 characters')
      .max(160, 'Promotion title cannot exceed 160 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Promotion description must be at least 10 characters')
      .max(1000, 'Promotion description cannot exceed 1000 characters'),
    promoCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,32}$/, 'Promo code must be 3-32 alphanumeric characters')
      .optional(),
    discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
    discountValue: z.coerce
      .number({ invalid_type_error: 'Discount value must be a valid number' })
      .finite('Discount value must be finite')
      .positive('Discount value must be greater than zero'),
    eligibilityScope: z.enum(['ALL_PUBLISHED', 'SPECIFIC_PROPERTIES']).default('ALL_PUBLISHED'),
    eligiblePropertyIds: z
      .array(z.string().trim().uuid('Each eligible property ID must be a valid UUID'))
      .optional(),
    minEligiblePrice: z.coerce
      .number({ invalid_type_error: 'Minimum eligible price must be a valid number' })
      .finite()
      .positive('Minimum eligible price must be positive')
      .optional(),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be in YYYY-MM-DD format'),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Promotion expiry date must be on or after the start date',
    path: ['endDate'],
  })
  .refine(
    (data) => data.discountType !== 'PERCENTAGE' || data.discountValue <= 100,
    {
      message: 'Percentage discount cannot exceed 100%',
      path: ['discountValue'],
    },
  )
  .refine(
    (data) =>
      data.eligibilityScope !== 'SPECIFIC_PROPERTIES' ||
      (data.eligiblePropertyIds && data.eligiblePropertyIds.length > 0),
    {
      message: 'Select at least one eligible property',
      path: ['eligiblePropertyIds'],
    },
  );

export const updatePromotionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Promotion title must be at least 3 characters')
      .max(160)
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, 'Promotion description must be at least 10 characters')
      .max(1000)
      .optional(),
    promoCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,32}$/, 'Promo code must be 3-32 alphanumeric characters')
      .optional(),
    discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']).optional(),
    discountValue: z.coerce
      .number({ invalid_type_error: 'Discount value must be a valid number' })
      .finite()
      .positive('Discount value must be greater than zero')
      .optional(),
    eligibilityScope: z.enum(['ALL_PUBLISHED', 'SPECIFIC_PROPERTIES']).optional(),
    eligiblePropertyIds: z
      .array(z.string().trim().uuid('Each eligible property ID must be a valid UUID'))
      .optional(),
    minEligiblePrice: z.coerce.number().finite().positive().optional(),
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
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one promotion field to update',
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'Promotion expiry date must be on or after the start date',
      path: ['endDate'],
    },
  );

export const updatePromotionStatusSchema = z
  .object({
    isActive: z.boolean().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  })
  .refine((data) => data.isActive !== undefined || data.status !== undefined, {
    message: 'Provide either isActive or status',
  });

const promotionRouter = Router();

promotionRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

promotionRouter.get(
  '/',
  validate({ query: listPromotionsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as {
        status?: 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'INACTIVE';
        search?: string;
        includeExpired?: boolean;
      };
      const result = await promotionService.listPromotions(query);
      return sendSuccess(res, result, 'Promotional offers fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

promotionRouter.post(
  '/',
  validate({ body: createPromotionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const created = await promotionService.createPromotion(
        authReq.user!.id,
        authReq.user!.role,
        req.body,
      );
      return sendSuccess(
        res,
        created,
        'Promotional offer created successfully',
        201,
      );
    } catch (error) {
      return next(error);
    }
  },
);

promotionRouter.patch(
  '/:id',
  validate({ params: promotionIdParamsSchema, body: updatePromotionSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const updated = await promotionService.updatePromotion(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
        req.body as UpdatePromotionInput,
      );
      return sendSuccess(
        res,
        updated,
        'Promotional offer updated successfully',
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

promotionRouter.patch(
  '/:id/status',
  validate({ params: promotionIdParamsSchema, body: updatePromotionStatusSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const body = req.body as z.infer<typeof updatePromotionStatusSchema>;
      const nextActive =
        body.isActive !== undefined ? body.isActive : body.status === 'ACTIVE';
      const updated = await promotionService.updatePromotionStatus(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
        nextActive,
      );
      return sendSuccess(
        res,
        updated,
        `Promotion ${nextActive ? 'activated' : 'deactivated'} successfully`,
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

export default promotionRouter;
