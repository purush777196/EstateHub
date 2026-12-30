import { PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { requireAuth, requireOwnership, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { ApiError } from '../../utils/apiError.js';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse.js';
import { buildPaginationMeta, parsePagination } from '../../utils/pagination.js';

const propertiesRouter = Router();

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
});

const searchQuerySchema = z.object({
  q: z.string().trim().max(150).optional().default(''),
  page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'Limit must be at least 1')
    .max(50, 'Page size cannot exceed 50')
    .default(10),
});

propertiesRouter.get(
  '/search',
  validate({ query: searchQuerySchema }),
  async (req, res, next) => {
    try {
      const { q, page, limit } = req.query as unknown as z.infer<typeof searchQuerySchema>;
      const skip = (page - 1) * limit;

      const where = {
        archivedAt: null,
        status: PropertyStatus.PUBLISHED,
        listingType: PropertyListingType.SALE,
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' as const } },
                { location: { is: { city: { contains: q, mode: 'insensitive' as const } } } },
                { location: { is: { locality: { contains: q, mode: 'insensitive' as const } } } },
              ],
            }
          : {}),
      };

      const [items, total] = await Promise.all([
        prisma.property.findMany({
          where,
          skip,
          take: limit,
          include: { location: true, images: true },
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
      status: (req.query.status as PropertyStatus) || PropertyStatus.PUBLISHED,
      ...(req.query.category ? { category: req.query.category as PropertyCategory } : {}),
      ...(req.query.listingType ? { listingType: req.query.listingType as PropertyListingType } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        include: { location: true, images: true },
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
      where: { id: String(req.params.id) },
      include: { location: true, images: true, amenities: { include: { amenity: true } } },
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
      const updated = await prisma.property.update({
        where: { id: String(req.params.id) },
        data: { status: body.status },
      });
      return sendSuccess(res, updated, 'Property status updated');
    } catch (err) {
      next(err);
    }
  },
);

export default propertiesRouter;
