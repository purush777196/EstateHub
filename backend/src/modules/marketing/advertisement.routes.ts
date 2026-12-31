import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { ApiError } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  advertisementService,
  MAX_BANNER_IMAGE_BYTES,
  type BannerPlacement,
  type CreateAdvertisementInput,
  type UpdateAdvertisementInput,
} from './advertisement.service.js';

export const advertisementIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid advertisement ID'),
});

export const BANNER_PLACEMENTS = [
  'HOME_HERO',
  'SEARCH_SIDEBAR',
  'LISTING_SPOTLIGHT',
  'CATEGORY_TOP',
] as const;

export const listAdvertisementsQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'SCHEDULED', 'INACTIVE', 'EXPIRED']).optional(),
  placement: z.enum(BANNER_PLACEMENTS).optional(),
  search: z.string().trim().max(120).optional(),
  includeExpired: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createAdvertisementSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Advertisement title must be at least 3 characters')
      .max(160, 'Advertisement title cannot exceed 160 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Advertisement description must be at least 10 characters')
      .max(1000, 'Advertisement description cannot exceed 1000 characters'),
    propertyId: z.string().trim().uuid('Invalid target property ID'),
    placement: z.enum(BANNER_PLACEMENTS),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be in YYYY-MM-DD format'),
    isActive: z
      .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
      .optional(),
    bannerImageBase64: z.string().optional(),
    bannerFileName: z.string().trim().max(255).optional(),
    approvedMediaUrl: z.string().trim().max(600).optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Advertisement expiry date must be on or after start date',
    path: ['endDate'],
  });

export const updateAdvertisementSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().min(10).max(1000).optional(),
    propertyId: z.string().trim().uuid('Invalid target property ID').optional(),
    placement: z.enum(BANNER_PLACEMENTS).optional(),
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
    isActive: z
      .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
      .optional(),
    bannerImageBase64: z.string().optional(),
    bannerFileName: z.string().trim().max(255).optional(),
    approvedMediaUrl: z.string().trim().max(600).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one advertisement field to update',
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'Advertisement expiry date must be on or after start date',
      path: ['endDate'],
    },
  );

const uploadBannerMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_BANNER_IMAGE_BYTES,
    files: 1,
  },
}).single('bannerImage');

const handleOptionalBannerUpload: RequestHandler = (req, res, next) => {
  const contentType = req.headers['content-type'] ?? '';
  if (!contentType.includes('multipart/form-data')) {
    return next();
  }
  uploadBannerMiddleware(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(413, 'Banner image exceeds the 5 MB maximum size limit'));
    }
    return next(
      ApiError.badRequest(
        err instanceof Error ? err.message : 'Invalid banner file upload payload',
      ),
    );
  });
};

const advertisementRouter = Router();

advertisementRouter.get(
  '/public',
  validate({
    query: z.object({
      placement: z.enum(BANNER_PLACEMENTS).optional(),
    }),
  }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { placement } = req.query as { placement?: BannerPlacement };
      const result = await advertisementService.listAdvertisements(
        { placement },
        { publicOnly: true },
      );
      return sendSuccess(res, result, 'Active public advertisements fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

advertisementRouter.use(
  requireAuth,
  requireRole('MARKETING_MANAGER', 'SUPER_ADMIN'),
);

advertisementRouter.get(
  '/',
  validate({ query: listAdvertisementsQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = req.query as {
        status?: 'ACTIVE' | 'SCHEDULED' | 'INACTIVE' | 'EXPIRED';
        placement?: BannerPlacement;
        search?: string;
        includeExpired?: boolean;
      };
      const result = await advertisementService.listAdvertisements(query);
      return sendSuccess(res, result, 'Advertisements fetched', 200);
    } catch (error) {
      return next(error);
    }
  },
);

advertisementRouter.post(
  '/',
  handleOptionalBannerUpload,
  validate({ body: createAdvertisementSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const created = await advertisementService.createAdvertisement(
        authReq.user!.id,
        authReq.user!.role,
        req.body as CreateAdvertisementInput,
        req.file,
      );
      return sendSuccess(
        res,
        created,
        'Advertisement created successfully',
        201,
      );
    } catch (error) {
      return next(error);
    }
  },
);

advertisementRouter.patch(
  '/:id',
  handleOptionalBannerUpload,
  validate({ params: advertisementIdParamsSchema, body: updateAdvertisementSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const updated = await advertisementService.updateAdvertisement(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
        req.body as UpdateAdvertisementInput,
        req.file,
      );
      return sendSuccess(
        res,
        updated,
        'Advertisement updated successfully',
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

advertisementRouter.delete(
  '/:id',
  validate({ params: advertisementIdParamsSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as RequestWithMeta;
      const removed = await advertisementService.deleteAdvertisement(
        String(req.params.id),
        authReq.user!.id,
        authReq.user!.role,
      );
      return sendSuccess(
        res,
        removed,
        'Advertisement removed successfully',
        200,
      );
    } catch (error) {
      return next(error);
    }
  },
);

export default advertisementRouter;
