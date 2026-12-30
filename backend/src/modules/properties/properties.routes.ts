import { PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { changeApproval } from '../seller/listingApproval.service.js';
import { requireAuth, requireOwnership, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { ApiError } from '../../utils/apiError.js';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';
import {
  buildPropertySearchWhere,
  propertyFilterSchema,
  type PropertyFilterQuery,
} from './propertyFilterSchema.js';

const propertiesRouter = Router();
const publicImages = { orderBy: [{ isCover: 'desc' as const }, { sortOrder: 'asc' as const }] };

const createPropertySchema = z.object({
  title: z.string().trim().min(4).max(200),
  description: z.string().trim().min(10),
  listingType: z.nativeEnum(PropertyListingType),
  category: z.nativeEnum(PropertyCategory),
  price: z.number().positive(),
  builtUpArea: z.number().positive(),
  areaUnit: z.string().trim().default('SQ_FT'),
  bedrooms: z.number().int().min(0).default(2),
  bathrooms: z.number().int().min(1).default(2),
  addressLine: z.string().trim().min(4),
  locationId: z.string().uuid(),
});

const statusSchema = z.object({
  status: z.nativeEnum(PropertyStatus),
  reason: z.string().trim().max(1000).optional(),
});

propertiesRouter.get(
  '/search',
  validate({ query: propertyFilterSchema }),
  async (req, res, next) => {
    try {
      const query = req.query as unknown as PropertyFilterQuery;
      const { page, limit } = query;
      const skip = (page - 1) * limit;
      const where = buildPropertySearchWhere(query);

      const [items, total] = await Promise.all([
        prisma.property.findMany({
          where,
          skip,
          take: limit,
          include: {
            location: true,
            images: publicImages,
            amenities: { include: { amenity: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.property.count({ where }),
      ]);

      return sendPaginated(res, items, buildPaginationMeta(page, limit, total));
    } catch (err) {
      next(err);
    }
  },
);

propertiesRouter.get('/', async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const where = {
      archivedAt: null,
      status: PropertyStatus.PUBLISHED,
      ...(req.query.category ? { category: req.query.category as PropertyCategory } : {}),
      ...(req.query.listingType ? { listingType: req.query.listingType as PropertyListingType } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        include: { location: true, images: publicImages },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.property.count({ where }),
    ]);

    return sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  } catch (err) {
    next(err);
  }
});

propertiesRouter.get('/:id', async (req, res, next) => {
  try {
    const item = await prisma.property.findUnique({
      where: { id: String(req.params.id), status: 'PUBLISHED', archivedAt: null },
      include: { location: true, images: publicImages, amenities: { include: { amenity: true } } },
    });
    if (!item) throw ApiError.notFound('Property not found');
    return sendSuccess(res, item, 'Property retrieved successfully');
  } catch (err) {
    next(err);
  }
});

propertiesRouter.post(
  '/',
  requireAuth,
  requireRole('SELLER', 'PROPERTY_OWNER', 'AGENT', 'BUILDER', 'SUPER_ADMIN'),
  validate({ body: createPropertySchema }),
  async (req: Request, res, next) => {
    try {
      const user = (req as RequestWithMeta).user!;
      const body = req.body as z.infer<typeof createPropertySchema>;
      const slug = `${body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;

      const created = await prisma.property.create({
        data: {
          ...body,
          slug,
          ownerId: user.id,
          status: 'DRAFT',
        },
      });
      return sendSuccess(res, created, 'Property created successfully', 201);
    } catch (err) {
      next(err);
    }
  },
);

propertiesRouter.patch(
  '/:id/status',
  requireAuth,
  requireOwnership(async (req) => {
    const prop = await prisma.property.findUnique({
      where: { id: String(req.params.id) },
      select: { ownerId: true },
    });
    return prop?.ownerId ?? null;
  }),
  validate({ body: statusSchema }),
  async (req: Request, res, next) => {
    try {
      const body = req.body as z.infer<typeof statusSchema>;
      const user = (req as RequestWithMeta).user!;
      const propertyId = String(req.params.id);
      const requestId = (req as RequestWithMeta).requestId;
      if (user.role === 'SELLER' && body.status === 'PENDING_APPROVAL') {
        const listing = await changeApproval(propertyId, { ownerId: user.id, status: body.status }, requestId);
        return sendSuccess(res, listing, 'Listing submitted for approval');
      }
      if (user.role === 'SUPER_ADMIN' && (body.status === 'APPROVED' || body.status === 'REJECTED')) {
        const listing = await changeApproval(propertyId, {
          reviewerId: user.id, status: body.status, reason: body.reason,
        }, requestId);
        return sendSuccess(res, listing, 'Review recorded');
      }
      const transitions: Partial<Record<PropertyStatus, PropertyStatus>> = {
        PENDING_APPROVAL: 'DRAFT', PUBLISHED: 'APPROVED', ARCHIVED: 'PUBLISHED',
      };
      const previous = transitions[body.status];
      if (user.role !== 'SUPER_ADMIN' && !previous) {
        throw ApiError.forbidden('Only administrators can set this status');
      }
      const updated = await prisma.property.update({
        where: {
          id: String(req.params.id),
          ...(user.role === 'SUPER_ADMIN' ? {} : { ownerId: user.id, status: previous, archivedAt: null }),
        },
        data: { status: body.status },
      });
      return sendSuccess(res, updated, 'Property status updated');
    } catch (err) {
      next(err);
    }
  },
);

export default propertiesRouter;
