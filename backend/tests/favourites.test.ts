import { Prisma, PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const PROPERTY_ID = '00000000-0000-0000-0000-000000000101';

describe('PR 004 – Buyer Favourites API (/api/buyer/favourites)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-buyer roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/buyer/favourites')).status).toBe(401);
    expect((await request(app).post(`/api/buyer/favourites/${PROPERTY_ID}`)).status).toBe(401);
    expect((await request(app).delete(`/api/buyer/favourites/${PROPERTY_ID}`)).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbiddenRes = await request(app)
      .get('/api/buyer/favourites')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbiddenRes.status).toBe(403);
  });

  it('rejects invalid propertyId params with 400 validation error', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);

    const res = await request(app)
      .post('/api/buyer/favourites/not-a-uuid')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
  });

  it('lists favourite properties and count on GET /api/buyer/favourites', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.buyerFavourite, 'findMany').mockResolvedValueOnce([
      {
        id: 'fav-1',
        userId: BUYER_ID,
        propertyId: PROPERTY_ID,
        createdAt: new Date('2026-12-30T08:00:00Z'),
        property: {
          id: PROPERTY_ID,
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
          amenities: [],
        },
      },
    ] as never);

    const res = await request(app)
      .get('/api/buyer/favourites')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.count).toBe(1);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0].id).toBe(PROPERTY_ID);
  });

  it('adds a favourite on POST and prevents duplicate favourites with 409', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValue({ id: PROPERTY_ID } as never);
    vi.spyOn(prisma.buyerFavourite, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.buyerFavourite, 'create').mockResolvedValueOnce({
      id: 'fav-1',
      userId: BUYER_ID,
      propertyId: PROPERTY_ID,
      createdAt: new Date('2026-12-30T08:00:00Z'),
      property: {
        id: PROPERTY_ID,
        title: 'Emerald Sky Residence',
      },
    } as never);

    const createdRes = await request(app)
      .post(`/api/buyer/favourites/${PROPERTY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(createdRes.status).toBe(201);
    expect(createdRes.body.success).toBe(true);
    expect(createdRes.body.data.propertyId).toBe(PROPERTY_ID);

    vi.spyOn(prisma.buyerFavourite, 'findUnique').mockResolvedValueOnce({ id: 'fav-1' } as never);

    const duplicateRes = await request(app)
      .post(`/api/buyer/favourites/${PROPERTY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.success).toBe(false);
    expect(duplicateRes.body.message).toMatch(/already/i);
  });

  it('removes a favourite on DELETE and returns 404 when not saved', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.buyerFavourite, 'findUnique').mockResolvedValueOnce({
      id: 'fav-1',
      userId: BUYER_ID,
    } as never);
    const deleteSpy = vi
      .spyOn(prisma.buyerFavourite, 'delete')
      .mockResolvedValueOnce({ id: 'fav-1' } as never);

    const deleteRes = await request(app)
      .delete(`/api/buyer/favourites/${PROPERTY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);
    expect(deleteRes.body.data).toEqual({ propertyId: PROPERTY_ID });
    expect(deleteSpy).toHaveBeenCalledTimes(1);

    vi.spyOn(prisma.buyerFavourite, 'findUnique').mockResolvedValueOnce(null);

    const missingRes = await request(app)
      .delete(`/api/buyer/favourites/${PROPERTY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(missingRes.status).toBe(404);
    expect(missingRes.body.success).toBe(false);
  });
});
