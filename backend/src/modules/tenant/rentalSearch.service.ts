import {
  Prisma,
  PropertyListingType,
  PropertyStatus,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { buildPaginationMeta } from '../../utils/pagination.js';
import {
  amenitiesQuerySchema,
  buildAmenitiesAndConditions,
  mapPropertyTypeFilter,
  optionalNonNegativeNumber,
  optionalTrimmedString,
  propertyTypeQuerySchema,
} from '../properties/propertyFilterSchema.js';

const FURNISHING_VALUES = ['UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED'] as const;

const furnishingQuerySchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    const normalized = String(val).trim().toUpperCase();
    return normalized === '' || normalized === 'ALL' ? undefined : normalized;
  },
  z.enum(FURNISHING_VALUES).optional(),
);

const bedroomsQuerySchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    const str = String(val).trim().toUpperCase();
    return str === '' || str === 'ALL' ? undefined : str;
  },
  z.coerce
    .number({ invalid_type_error: 'Bedrooms must be a valid integer' })
    .int('Bedrooms must be an integer')
    .min(0, 'Bedrooms cannot be negative')
    .max(10, 'Bedrooms filter cannot exceed 10')
    .optional(),
);

export const rentalSearchQuerySchema = z
  .object({
    q: z.string().trim().max(150).optional().default(''),
    city: optionalTrimmedString(100),
    locality: optionalTrimmedString(150),
    minRent: optionalNonNegativeNumber('Minimum monthly rent'),
    maxRent: optionalNonNegativeNumber('Maximum monthly rent'),
    propertyType: propertyTypeQuerySchema,
    bedrooms: bedroomsQuerySchema,
    furnishing: furnishingQuerySchema,
    amenities: amenitiesQuerySchema,
    sortBy: z.enum(['newest', 'rent_asc', 'rent_desc']).default('newest'),
    page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be at least 1')
      .max(50, 'Page size cannot exceed 50')
      .default(9),
  })
  .refine(
    (data) =>
      data.minRent === undefined ||
      data.maxRent === undefined ||
      data.maxRent >= data.minRent,
    {
      message: 'Maximum monthly rent must be greater than or equal to minimum monthly rent',
      path: ['maxRent'],
    },
  );

export type RentalSearchQuery = z.infer<typeof rentalSearchQuerySchema>;

export function buildRentalSearchWhere(
  query: RentalSearchQuery,
): Prisma.PropertyWhereInput {
  const andConditions: Prisma.PropertyWhereInput[] = [];

  if (query.q) {
    andConditions.push({
      OR: [
        { title: { contains: query.q, mode: 'insensitive' } },
        { location: { is: { city: { contains: query.q, mode: 'insensitive' } } } },
        { location: { is: { locality: { contains: query.q, mode: 'insensitive' } } } },
      ],
    });
  }

  if (query.city && query.city.toUpperCase() !== 'ALL') {
    andConditions.push({
      location: { is: { city: { contains: query.city, mode: 'insensitive' } } },
    });
  }

  if (query.locality) {
    andConditions.push({
      location: { is: { locality: { contains: query.locality, mode: 'insensitive' } } },
    });
  }

  if (query.amenities.length > 0) {
    andConditions.push(...buildAmenitiesAndConditions(query.amenities));
  }

  const categoryFilter = mapPropertyTypeFilter(query.propertyType);

  const where: Prisma.PropertyWhereInput = {
    archivedAt: null,
    status: PropertyStatus.PUBLISHED,
    listingType: PropertyListingType.RENT,
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(query.bedrooms !== undefined ? { bedrooms: { gte: query.bedrooms } } : {}),
    ...(query.furnishing ? { furnishing: query.furnishing } : {}),
    ...(andConditions.length > 0 ? { AND: andConditions } : {}),
  };

  if (query.minRent !== undefined || query.maxRent !== undefined) {
    where.price = {
      ...(query.minRent !== undefined ? { gte: query.minRent } : {}),
      ...(query.maxRent !== undefined ? { lte: query.maxRent } : {}),
    };
  }

  return where;
}

function resolveRentalOrderBy(
  sortBy: RentalSearchQuery['sortBy'],
): Prisma.PropertyOrderByWithRelationInput {
  if (sortBy === 'rent_asc') return { price: 'asc' };
  if (sortBy === 'rent_desc') return { price: 'desc' };
  return { createdAt: 'desc' };
}

export const rentalSearchService = {
  async searchAvailableRentals(query: RentalSearchQuery) {
    const where = buildRentalSearchWhere(query);
    const skip = (query.page - 1) * query.limit;
    const orderBy = resolveRentalOrderBy(query.sortBy);

    const [items, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: query.limit,
        include: {
          location: true,
          images: true,
          amenities: { include: { amenity: true } },
        },
        orderBy,
      }),
      prisma.property.count({ where }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, total),
    };
  },

  async getAvailableRentalById(propertyId: string) {
    const property = await prisma.property.findFirst({
      where: {
        id: propertyId,
        archivedAt: null,
        status: PropertyStatus.PUBLISHED,
        listingType: PropertyListingType.RENT,
      },
      include: {
        location: true,
        images: true,
        amenities: { include: { amenity: true } },
      },
    });

    if (!property) {
      throw ApiError.notFound('Available rental property not found');
    }

    return property;
  },
};
