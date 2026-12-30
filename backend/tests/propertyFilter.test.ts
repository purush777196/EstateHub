import { Prisma, PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';

describe('PR 003 – Advanced Property Filtering (GET /api/properties/search)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects invalid price/area ranges, negative values, and invalid propertyType with 400', async () => {
    const app = createApp();

    const invertedPrice = await request(app).get(
      '/api/properties/search?minPrice=10000000&maxPrice=5000000',
    );
    expect(invertedPrice.status).toBe(400);
    expect(invertedPrice.body.success).toBe(false);
    expect(invertedPrice.body.message).toBe('Validation failed');

    const invertedArea = await request(app).get(
      '/api/properties/search?minArea=2500&maxArea=1200',
    );
    expect(invertedArea.status).toBe(400);
    expect(invertedArea.body.success).toBe(false);

    const negativePrice = await request(app).get('/api/properties/search?minPrice=-500');
    expect(negativePrice.status).toBe(400);

    const invalidType = await request(app).get('/api/properties/search?propertyType=CASTLE');
    expect(invalidType.status).toBe(400);
  });

  it('applies location, propertyType, price range, area range, and amenities filters while preserving keyword search and pagination', async () => {
    const app = createApp();

    const findManySpy = vi.spyOn(prisma.property, 'findMany').mockResolvedValueOnce([
      {
        id: 'prop-201',
        title: 'Sovereign Sky Villa',
        slug: 'sovereign-sky-villa',
        description: 'Gated luxury villa',
        listingType: PropertyListingType.SALE,
        category: PropertyCategory.VILLA,
        status: PropertyStatus.PUBLISHED,
        price: new Prisma.Decimal(18500000),
        builtUpArea: new Prisma.Decimal(2800),
        areaUnit: 'SQ_FT',
        bedrooms: 4,
        bathrooms: 4,
        addressLine: 'Jubilee Hills, Hyderabad',
        location: { city: 'Hyderabad', locality: 'Jubilee Hills' },
        images: [{ url: '/images/property-fallback.svg' }],
        amenities: [{ amenity: { name: 'Swimming Pool' } }, { amenity: { name: 'Clubhouse' } }],
      },
    ] as never);
    const countSpy = vi.spyOn(prisma.property, 'count').mockResolvedValueOnce(11);

    const res = await request(app).get(
      '/api/properties/search?q=Villa&location=Hyderabad&propertyType=VILLA&minPrice=10000000&maxPrice=25000000&minArea=2000&maxArea=4000&amenities=Swimming%20Pool,Clubhouse&page=2&limit=5',
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toEqual({
      page: 2,
      limit: 5,
      total: 11,
      totalPages: 3,
    });

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 5,
        take: 5,
        where: expect.objectContaining({
          archivedAt: null,
          status: PropertyStatus.PUBLISHED,
          listingType: PropertyListingType.SALE,
          category: PropertyCategory.VILLA,
          price: { gte: 10000000, lte: 25000000 },
          builtUpArea: { gte: 2000, lte: 4000 },
          OR: [
            { title: { contains: 'Villa', mode: 'insensitive' } },
            { location: { is: { city: { contains: 'Villa', mode: 'insensitive' } } } },
            { location: { is: { locality: { contains: 'Villa', mode: 'insensitive' } } } },
          ],
          location: {
            is: {
              OR: [
                { city: { contains: 'Hyderabad', mode: 'insensitive' } },
                { locality: { contains: 'Hyderabad', mode: 'insensitive' } },
                { state: { contains: 'Hyderabad', mode: 'insensitive' } },
              ],
            },
          },
          AND: [
            {
              amenities: {
                some: {
                  amenity: {
                    OR: [
                      { name: { equals: 'Swimming Pool', mode: 'insensitive' } },
                      { slug: { equals: 'swimming-pool', mode: 'insensitive' } },
                      { name: { contains: 'Swimming Pool', mode: 'insensitive' } },
                    ],
                  },
                },
              },
            },
            {
              amenities: {
                some: {
                  amenity: {
                    OR: [
                      { name: { equals: 'Clubhouse', mode: 'insensitive' } },
                      { slug: { equals: 'clubhouse', mode: 'insensitive' } },
                      { name: { contains: 'Clubhouse', mode: 'insensitive' } },
                    ],
                  },
                },
              },
            },
          ],
        }),
      }),
    );
    expect(countSpy).toHaveBeenCalledTimes(1);
  });

  it('ignores empty filter params and maps OFFICE_SPACE to OFFICE and COMMERCIAL', async () => {
    const app = createApp();

    const findManySpy = vi.spyOn(prisma.property, 'findMany').mockResolvedValueOnce([]);
    vi.spyOn(prisma.property, 'count').mockResolvedValueOnce(0);

    const res = await request(app).get(
      '/api/properties/search?location=&propertyType=OFFICE_SPACE&minPrice=&maxPrice=&minArea=&maxArea=&amenities=',
    );

    expect(res.status).toBe(200);
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          archivedAt: null,
          status: PropertyStatus.PUBLISHED,
          listingType: PropertyListingType.SALE,
          category: { in: [PropertyCategory.OFFICE, PropertyCategory.COMMERCIAL] },
        }),
      }),
    );

    const calledWhere = findManySpy.mock.calls[0]?.[0]?.where as Record<string, unknown>;
    expect(calledWhere.price).toBeUndefined();
    expect(calledWhere.builtUpArea).toBeUndefined();
    expect(calledWhere.location).toBeUndefined();
    expect(calledWhere.AND).toBeUndefined();
  });
});
