import { Prisma, PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';

describe('PR 002 – Property Search API (GET /api/properties/search)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects limit > 50 and page < 1 with Zod validation (400)', async () => {
    const app = createApp();

    const overLimit = await request(app).get('/api/properties/search?q=villa&limit=51&page=1');
    expect(overLimit.status).toBe(400);
    expect(overLimit.body.success).toBe(false);
    expect(overLimit.body.message).toBe('Validation failed');

    const badPage = await request(app).get('/api/properties/search?page=0&limit=10');
    expect(badPage.status).toBe(400);
    expect(badPage.body.success).toBe(false);
  });

  it('queries only published, non-archived SALE properties with case-insensitive title/city/locality filters', async () => {
    const app = createApp();

    const findManySpy = vi.spyOn(prisma.property, 'findMany').mockResolvedValueOnce([
      {
        id: 'prop-101',
        title: 'Emerald Sky Residence',
        slug: 'emerald-sky-residence',
        description: 'Luxury 3 BHK apartment',
        listingType: PropertyListingType.SALE,
        category: PropertyCategory.APARTMENT,
        status: PropertyStatus.PUBLISHED,
        price: new Prisma.Decimal(8500000),
        builtUpArea: new Prisma.Decimal(1750),
        areaUnit: 'SQ_FT',
        bedrooms: 3,
        bathrooms: 2,
        addressLine: 'Benz Circle, Vijayawada',
        location: { city: 'Vijayawada', locality: 'Benz Circle' },
        images: [{ url: '/images/property-fallback.svg' }],
      },
    ] as never);
    const countSpy = vi.spyOn(prisma.property, 'count').mockResolvedValueOnce(15);

    const res = await request(app).get('/api/properties/search?q=vijayawada&page=2&limit=5');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].title).toBe('Emerald Sky Residence');
    expect(res.body.pagination).toEqual({
      page: 2,
      limit: 5,
      total: 15,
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
          OR: [
            { title: { contains: 'vijayawada', mode: 'insensitive' } },
            { location: { is: { city: { contains: 'vijayawada', mode: 'insensitive' } } } },
            { location: { is: { locality: { contains: 'vijayawada', mode: 'insensitive' } } } },
          ],
        }),
      }),
    );
    expect(countSpy).toHaveBeenCalledTimes(1);
  });
});
