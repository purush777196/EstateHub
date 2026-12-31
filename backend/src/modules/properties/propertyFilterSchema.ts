import {
  Prisma,
  PropertyCategory,
  PropertyListingType,
  PropertyStatus,
} from '@prisma/client';
import { z } from 'zod';

export const PROPERTY_TYPE_VALUES = [
  'ALL',
  'APARTMENT',
  'VILLA',
  'INDEPENDENT_HOUSE',
  'RESIDENTIAL_PLOT',
  'AGRICULTURAL_LAND',
  'COMMERCIAL',
  'OFFICE',
  'OFFICE_SPACE',
  'WAREHOUSE',
] as const;

export const optionalTrimmedString = (maxLength: number) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === null) return undefined;
      const trimmed = String(val).trim();
      return trimmed === '' ? undefined : trimmed;
    },
    z.string().max(maxLength).optional(),
  );

export const optionalNonNegativeNumber = (label: string) =>
  z.preprocess(
    (val) => (val === '' || val === undefined || val === null ? undefined : val),
    z.coerce
      .number({ invalid_type_error: `${label} must be a valid number` })
      .finite(`${label} must be a finite number`)
      .min(0, `${label} cannot be negative`)
      .optional(),
  );

export const amenitiesQuerySchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return [];
  const rawItems = Array.isArray(val) ? val : String(val).split(',');
  const cleaned = rawItems
    .map((item) => String(item).trim())
    .filter((item) => item.length > 0);
  return Array.from(new Set(cleaned));
}, z.array(z.string().max(100, 'Amenity name is too long')).max(20, 'Too many amenities selected').default([]));

export const propertyTypeQuerySchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    const normalized = String(val).trim().toUpperCase();
    return normalized === '' || normalized === 'ALL' ? undefined : normalized;
  },
  z.enum(PROPERTY_TYPE_VALUES).optional(),
);

export const propertyFilterSchema = z
  .object({
    q: z.string().trim().max(150).optional().default(''),
    page: z.coerce.number().int().min(1, 'Page must be at least 1').default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'Limit must be at least 1')
      .max(50, 'Page size cannot exceed 50')
      .default(10),
    location: optionalTrimmedString(150),
    propertyType: propertyTypeQuerySchema,
    minPrice: optionalNonNegativeNumber('Minimum price'),
    maxPrice: optionalNonNegativeNumber('Maximum price'),
    minArea: optionalNonNegativeNumber('Minimum area'),
    maxArea: optionalNonNegativeNumber('Maximum area'),
    amenities: amenitiesQuerySchema,
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.maxPrice >= data.minPrice,
    {
      message: 'Maximum price must be greater than or equal to minimum price',
      path: ['maxPrice'],
    },
  )
  .refine(
    (data) =>
      data.minArea === undefined ||
      data.maxArea === undefined ||
      data.maxArea >= data.minArea,
    {
      message: 'Maximum area must be greater than or equal to minimum area',
      path: ['maxArea'],
    },
  );

export type PropertyFilterQuery = z.infer<typeof propertyFilterSchema>;

export function mapPropertyTypeFilter(
  propertyType: PropertyFilterQuery['propertyType'],
): Prisma.PropertyWhereInput['category'] | undefined {
  if (!propertyType || propertyType === 'ALL') return undefined;
  if (propertyType === 'OFFICE_SPACE') {
    return { in: [PropertyCategory.OFFICE, PropertyCategory.COMMERCIAL] };
  }
  return propertyType as PropertyCategory;
}

export function buildAmenitiesAndConditions(
  amenities: string[],
): Prisma.PropertyWhereInput[] {
  return amenities.map((amenityTerm) => {
    const slugCandidate = amenityTerm.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return {
      amenities: {
        some: {
          amenity: {
            OR: [
              { name: { equals: amenityTerm, mode: 'insensitive' } },
              { slug: { equals: slugCandidate, mode: 'insensitive' } },
              { name: { contains: amenityTerm, mode: 'insensitive' } },
            ],
          },
        },
      },
    };
  });
}

export function buildPropertySearchWhere(
  filters: PropertyFilterQuery,
): Prisma.PropertyWhereInput {
  const locationFilter =
    filters.location && filters.location.toUpperCase() !== 'ALL'
      ? filters.location
      : undefined;

  const categoryFilter = mapPropertyTypeFilter(filters.propertyType);

  const where: Prisma.PropertyWhereInput = {
    archivedAt: null,
    status: PropertyStatus.PUBLISHED,
    listingType: PropertyListingType.SALE,
    ...(filters.q
      ? {
          OR: [
            { title: { contains: filters.q, mode: 'insensitive' } },
            { location: { is: { city: { contains: filters.q, mode: 'insensitive' } } } },
            { location: { is: { locality: { contains: filters.q, mode: 'insensitive' } } } },
          ],
        }
      : {}),
    ...(locationFilter
      ? {
          location: {
            is: {
              OR: [
                { city: { contains: locationFilter, mode: 'insensitive' } },
                { locality: { contains: locationFilter, mode: 'insensitive' } },
                { state: { contains: locationFilter, mode: 'insensitive' } },
              ],
            },
          },
        }
      : {}),
    ...(categoryFilter ? { category: categoryFilter } : {}),
  };

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    where.price = {
      ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
      ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
    };
  }

  if (filters.minArea !== undefined || filters.maxArea !== undefined) {
    where.builtUpArea = {
      ...(filters.minArea !== undefined ? { gte: filters.minArea } : {}),
      ...(filters.maxArea !== undefined ? { lte: filters.maxArea } : {}),
    };
  }

  if (filters.amenities.length > 0) {
    where.AND = buildAmenitiesAndConditions(filters.amenities);
  }

  return where;
}
