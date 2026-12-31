import {
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceStatus,
} from '@prisma/client';
import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  requireAuth,
  requireOwnership,
  requireRole,
} from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { ApiError } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  MAX_MAINTENANCE_IMAGE_BYTES,
  tenantMaintenanceService,
  type CreateMaintenanceInput,
} from './tenantMaintenance.service.js';

export const maintenanceIdParamsSchema = z.object({
  id: z.string().trim().uuid('Invalid maintenance request ID'),
});

export const createMaintenanceSchema = z.object({
  agreementId: z.string().trim().uuid('Invalid rental agreement ID').optional(),
  propertyId: z.string().trim().uuid('Invalid property ID').optional(),
  title: z
    .string()
    .trim()
    .min(4, 'Request title must be at least 4 characters')
    .max(180, 'Request title cannot exceed 180 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(2000, 'Description cannot exceed 2000 characters'),
  category: z.nativeEnum(MaintenanceCategory),
  priority: z.nativeEnum(MaintenancePriority).default(MaintenancePriority.MEDIUM),
  attachmentBase64: z.string().optional(),
  attachmentName: z.string().trim().max(255).optional(),
});

export const listMaintenanceQuerySchema = z.object({
  status: z.nativeEnum(MaintenanceStatus).optional(),
  search: z.string().trim().max(150).optional(),
});

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_MAINTENANCE_IMAGE_BYTES + 1,
    files: 1,
  },
}).single('image');

const optionalMultipartImage: RequestHandler = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }
  uploadMiddleware(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(413, 'Image attachment exceeds 5 MB limit'));
    }
    return next(ApiError.badRequest('Invalid maintenance image upload payload'));
  });
};

const tenantMaintenanceRouter = Router();

tenantMaintenanceRouter.use(requireAuth, requireRole('TENANT', 'SUPER_ADMIN'));

const enforceTenantAccount = requireOwnership(async (req) => {
  const reqMeta = req as RequestWithMeta;
  const targetUserId = req.params.userId ? String(req.params.userId) : reqMeta.user?.id;
  if (!targetUserId) return null;
  return tenantMaintenanceService.findOwnerUserId(targetUserId);
});

const enforceMaintenanceOwner = requireOwnership(async (req) => {
  return tenantMaintenanceService.findMaintenanceTenantId(String(req.params.id));
});

tenantMaintenanceRouter.post(
  '/',
  enforceTenantAccount,
  optionalMultipartImage,
  validate({ body: createMaintenanceSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reqMeta = req as RequestWithMeta;
      const authUser = reqMeta.user!;
      const body = req.body as CreateMaintenanceInput;
      const created = await tenantMaintenanceService.createMaintenanceRequest(
        authUser.id,
        authUser.role,
        body,
        req.file,
        reqMeta.requestId,
      );
      return sendSuccess(
        res,
        created,
        'Maintenance request submitted successfully',
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

tenantMaintenanceRouter.get(
  '/',
  enforceTenantAccount,
  validate({ query: listMaintenanceQuerySchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const query = req.query as z.infer<typeof listMaintenanceQuerySchema>;
      const result = await tenantMaintenanceService.listMaintenanceRequests(
        authUser.id,
        query,
      );
      return sendSuccess(
        res,
        result,
        'Maintenance requests retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

tenantMaintenanceRouter.get(
  '/:id',
  validate({ params: maintenanceIdParamsSchema }),
  enforceMaintenanceOwner,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const record = await tenantMaintenanceService.getMaintenanceRequestById(
        String(req.params.id),
      );
      return sendSuccess(
        res,
        record,
        'Maintenance request details retrieved successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

export default tenantMaintenanceRouter;
