import { Prisma, PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const PROPERTY_ID = '00000000-0000-0000-0000-000000000101';

describe('PR 006 – Buyer View History API (/api/buyer/view-history)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-buyer roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/buyer/view-history')).status).toBe(401);
    expect((await request(app).post(`/api/buyer/view-history/${PROPERTY_ID}`)).status).toBe(401);
    expect((await request(app).delete(`/api/buyer/view-history/${PROPERTY_ID}`)).status).toBe(401);
    expect((await request(app).delete('/api/buyer/view-history')).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/buyer/view-history')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('rejects invalid propertyId with 400 validation failed', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);

    const res = await request(app)
      .post('/api/buyer/view-history/invalid-id')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
  });

  it('lists view history newest first on GET /api/buyer/view-history', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    const findManySpy = vi
      .spyOn(prisma.propertyViewHistory, 'findMany')
      .mockResolvedValueOnce([
        {
          id: 'vh-1',
          userId: BUYER_ID,
          propertyId: PROPERTY_ID,
          viewedAt: new Date('2026-12-30T10:00:00Z'),
          property: {
            id: PROPERTY_ID,
            title: 'Emerald Sky Residence',
            slug: 'emerald-sky-residence',
            description: 'Modern apartment',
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
      .get('/api/buyer/view-history')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.count).toBe(1);
    expect(res.body.data.items[0].id).toBe(PROPERTY_ID);
    expect(res.body.data.items[0].viewedAt).toBe('2026-12-30T10:00:00.000Z');
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { viewedAt: 'desc' },
      }),
    );
  });

  it('upserts view history on POST to prevent duplicates and returns 404 for unknown properties', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce(null);

    const missingRes = await request(app)
      .post(`/api/buyer/view-history/${PROPERTY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(missingRes.status).toBe(404);

    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({ id: PROPERTY_ID } as never);
    const upsertSpy = vi
      .spyOn(prisma.propertyViewHistory, 'upsert')
      .mockResolvedValueOnce({
        id: 'vh-1',
        userId: BUYER_ID,
        propertyId: PROPERTY_ID,
        viewedAt: new Date('2026-12-30T10:05:00Z'),
        property: { id: PROPERTY_ID, title: 'Emerald Sky Residence' },
      } as never);

    const res = await request(app)
      .post(`/api/buyer/view-history/${PROPERTY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.propertyId).toBe(PROPERTY_ID);
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId_propertyId: { userId: BUYER_ID, propertyId: PROPERTY_ID } },
      }),
    );
  });

  it('deletes individual entry and clears all history on DELETE', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.propertyViewHistory, 'findUnique').mockResolvedValueOnce({
      id: 'vh-1',
      userId: BUYER_ID,
    } as never);
    const deleteSpy = vi
      .spyOn(prisma.propertyViewHistory, 'delete')
      .mockResolvedValueOnce({ id: 'vh-1' } as never);

    const delOne = await request(app)
      .delete(`/api/buyer/view-history/${PROPERTY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(delOne.status).toBe(200);
    expect(delOne.body.data).toEqual({ propertyId: PROPERTY_ID });
    expect(deleteSpy).toHaveBeenCalledTimes(1);

    const deleteManySpy = vi
      .spyOn(prisma.propertyViewHistory, 'deleteMany')
      .mockResolvedValueOnce({ count: 3 } as never);

    const clearRes = await request(app)
      .delete('/api/buyer/view-history')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(clearRes.status).toBe(200);
    expect(clearRes.body.data).toEqual({ clearedCount: 3 });
    expect(deleteManySpy).toHaveBeenCalledWith({ where: { userId: BUYER_ID } });
  });
});
