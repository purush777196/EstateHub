import { PropertyCategory } from '@prisma/client';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  assertNoProtectedCharacteristics,
  audienceService,
  type AudienceInterestCategory,
  type AudienceSegmentInput,
  type UpdateAudienceSegmentInput,
} from './audience.service.js';

export const audienceIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid audience segment ID'),
});

export const listAudiencesQuerySchema = z.object({
  interestCategory: z.enum(['BUYER', 'TENANT', 'BOTH']).optional(),
  propertyType: z.nativeEnum(PropertyCategory).optional(),
  search: z.string().trim().max(120).optional(),
});

export const createAudienceSegmentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Segment name must be at least 3 characters')
      .max(140, 'Segment name cannot exceed 140 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Segment description must be at least 10 characters')
      .max(600, 'Segment description cannot exceed 600 characters'),
    preferredLocations: z
      .array(z.string().trim().min(2).max(100))
      .max(15, 'Select at most 15 locations')
      .default([]),
    preferredPropertyTypes: z
      .array(z.nativeEnum(PropertyCategory))
      .max(10)
      .default([]),
    budgetMin: z.coerce
      .number({ invalid_type_error: 'Minimum budget must be a valid number' })
      .finite()
      .nonnegative('Minimum budget cannot be negative')
      .optional(),
    budgetMax: z.coerce
      .number({ invalid_type_error: 'Maximum budget must be a valid number' })
      .finite()
      .positive('Maximum budget must be greater than zero')
      .optional(),
    interestCategory: z.enum(['BUYER', 'TENANT', 'BOTH']),
  })
  .strict('Protected or unpermitted segmentation attributes are not allowed')
  .refine(
    (data) =>
      data.budgetMin === undefined ||
      data.budgetMax === undefined ||
      data.budgetMax >= data.budgetMin,
    {
      message: 'Maximum budget must be greater than or equal to minimum budget',
      path: ['budgetMax'],
    },
  );

export const updateAudienceSegmentSchema = z
  .object({
    name: z.string().trim().min(3).max(140).optional(),
    description: z.string().trim().min(10).max(600).optional(),
    preferredLocations: z
      .array(z.string().trim().min(2).max(100))
      .max(15)
      .optional(),
    preferredPropertyTypes: z
      .array(z.nativeEnum(PropertyCategory))
      .max(10)
      .optional(),
    budgetMin: z.coerce
      .number({ invalid_type_error: 'Minimum budget must be a valid number' })
      .finite()
      .nonnegative()
      .nullable()
      .optional(),
    budgetMax: z.coerce
      .number({ invalid_type_error: 'Maximum budget must be a valid number' })
      .finite()
      .positive()
      .nullable()
      .optional(),
    interestCategory: z.enum(['BUYER', 'TENANT', 'BOTH']).optional(),
  })
  .strict('Protected or unpermitted segmentation attributes are not allowed')
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one audience segment field to update',
  });

const audienceRouter = Router();

audienceRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

audienceRouter.get(
  '/',
  validate({ query: listAudiencesQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as {
        interestCategory?: AudienceInterestCategory;
        propertyType?: PropertyCategory;
        search?: string;
      };
      const result = await audienceService.listAudienceSegments(query);
      return sendSuccess(res, result, 'Audience segments fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

audienceRouter.post(
  '/',
  (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
        assertNoProtectedCharacteristics(req.body as Record<string, unknown>);
      }
      next();
    } catch (error) {
      next(error);
    }
  },
  validate({ body: createAudienceSegmentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const created = await audienceService.createAudienceSegment(
        authReq.user!.id,
        authReq.user!.role,
        req.body as Record<string, unknown>,
        req.body as AudienceSegmentInput,
      );
      return sendSuccess(
        res,
        created,
        'Audience segment created successfully',
        201,
      );
    } catch (error) {
      return next(error);
    }
  },
);

audienceRouter.patch(
  '/:id',
  (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
        assertNoProtectedCharacteristics(req.body as Record<string, unknown>);
      }
      next();
    } catch (error) {
      next(error);
    }
  },
  validate({ params: audienceIdParamsSchema, body: updateAudienceSegmentSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const updated = await audienceService.updateAudienceSegment(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
        req.body as Record<string, unknown>,
        req.body as UpdateAudienceSegmentInput,
      );
      return sendSuccess(
        res,
        updated,
        'Audience segment updated successfully',
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

audienceRouter.delete(
  '/:id',
  validate({ params: audienceIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const removed = await audienceService.deleteAudienceSegment(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
      );
      return sendSuccess(
        res,
        removed,
        'Audience segment deleted successfully',
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

export default audienceRouter;
