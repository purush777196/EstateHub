import { Prisma, PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const RENTAL_ID = '00000000-0000-0000-0000-000000000601';

describe('PR 022 – Rental Property Discovery API (/api/tenant/rentals)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-tenant roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/rentals')).status).toBe(401);
    expect((await request(app).get(`/api/tenant/rentals/${RENTAL_ID}`)).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/tenant/rentals')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('validates rental query params and UUID params with Zod (400)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    const badRange = await request(app)
      .get('/api/tenant/rentals?minRent=50000&maxRent=20000')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(badRange.status).toBe(400);
    expect(badRange.body.message).toBe('Validation failed');

    const badSort = await request(app)
      .get('/api/tenant/rentals?sortBy=invalid')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(badSort.status).toBe(400);

    const badId = await request(app)
      .get('/api/tenant/rentals/not-a-uuid')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(badId.status).toBe(400);
  });

  it('queries strictly published, non-archived RENT listings with filters, sorting, and pagination', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    const findManySpy = vi.spyOn(prisma.property, 'findMany').mockResolvedValueOnce([
      {
        id: RENTAL_ID,
        title: '2 BHK Indiranagar Suite',
        slug: '2-bhk-indiranagar-suite',
        description: 'Bright furnished flat',
        listingType: PropertyListingType.RENT,
        category: PropertyCategory.APARTMENT,
        status: PropertyStatus.PUBLISHED,
        price: new Prisma.Decimal(32000),
        builtUpArea: new Prisma.Decimal(1250),
        areaUnit: 'SQ_FT',
        bedrooms: 2,
        bathrooms: 2,
        furnishing: 'FURNISHED',
        addressLine: '100 Feet Road, Indiranagar',
        location: { city: 'Bengaluru', locality: 'Indiranagar' },
        images: [{ url: '/images/property-fallback.svg' }],
        amenities: [{ amenity: { name: 'Power Backup' } }],
      },
    ] as never);
    const countSpy = vi.spyOn(prisma.property, 'count').mockResolvedValueOnce(14);

    const res = await request(app)
      .get(
        '/api/tenant/rentals?city=Bengaluru&locality=Indiranagar&minRent=20000&maxRent=45000&propertyType=APARTMENT&bedrooms=2&furnishing=FURNISHED&amenities=Power%20Backup&sortBy=rent_asc&page=2&limit=5',
      )
      .set('Authorization', `Bearer ${tenantToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toEqual({
      page: 2,
      limit: 5,
      total: 14,
      totalPages: 3,
    });

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 5,
        take: 5,
        orderBy: { price: 'asc' },
        where: expect.objectContaining({
          archivedAt: null,
          status: PropertyStatus.PUBLISHED,
          listingType: PropertyListingType.RENT,
          category: PropertyCategory.APARTMENT,
          bedrooms: { gte: 2 },
          furnishing: 'FURNISHED',
          price: { gte: 20000, lte: 45000 },
        }),
      }),
    );
    expect(countSpy).toHaveBeenCalledTimes(1);
  });

  it('returns available rental details on GET /:id and 404 for occupied/archived/sale listings', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: RENTAL_ID,
      title: '2 BHK Indiranagar Suite',
      listingType: PropertyListingType.RENT,
      status: PropertyStatus.PUBLISHED,
    } as never);

    const okRes = await request(app)
      .get(`/api/tenant/rentals/${RENTAL_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.id).toBe(RENTAL_ID);

    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce(null);

    const notFoundRes = await request(app)
      .get(`/api/tenant/rentals/${RENTAL_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(notFoundRes.status).toBe(404);
  });
});
