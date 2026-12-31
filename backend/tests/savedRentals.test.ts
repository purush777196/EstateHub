import { Prisma, PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const RENTAL_ID = '00000000-0000-0000-0000-000000000601';

describe('PR 023 – Saved Rental Properties API (/api/tenant/saved-rentals)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-tenant roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/saved-rentals')).status).toBe(401);
    expect((await request(app).post(`/api/tenant/saved-rentals/${RENTAL_ID}`)).status).toBe(401);
    expect((await request(app).delete(`/api/tenant/saved-rentals/${RENTAL_ID}`)).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/tenant/saved-rentals')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('allows saving only published RENT properties (400 for SALE or RENTED) and prevents duplicates (409)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);

    // Reject SALE property
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: RENTAL_ID,
      listingType: PropertyListingType.SALE,
      status: PropertyStatus.PUBLISHED,
    } as never);

    const saleRes = await request(app)
      .post(`/api/tenant/saved-rentals/${RENTAL_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(saleRes.status).toBe(400);

    // Reject occupied RENTED property
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: RENTAL_ID,
      listingType: PropertyListingType.RENT,
      status: PropertyStatus.RENTED,
    } as never);

    const rentedRes = await request(app)
      .post(`/api/tenant/saved-rentals/${RENTAL_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(rentedRes.status).toBe(400);

    // Reject duplicate save
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: RENTAL_ID,
      listingType: PropertyListingType.RENT,
      status: PropertyStatus.PUBLISHED,
    } as never);
    vi.spyOn(prisma.buyerFavourite, 'findUnique').mockResolvedValueOnce({ id: 'fav-1' } as never);

    const dupRes = await request(app)
      .post(`/api/tenant/saved-rentals/${RENTAL_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(dupRes.status).toBe(409);
  });

  it('saves eligible rental (201), lists saved rentals with availability (200), and removes saved rental (200)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: RENTAL_ID,
      listingType: PropertyListingType.RENT,
      status: PropertyStatus.PUBLISHED,
    } as never);
    vi.spyOn(prisma.buyerFavourite, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.buyerFavourite, 'create').mockResolvedValueOnce({
      id: 'fav-r-1',
      userId: TENANT_ID,
      propertyId: RENTAL_ID,
      createdAt: new Date('2026-12-31T03:00:00Z'),
      property: {
        id: RENTAL_ID,
        title: '2 BHK Indiranagar Suite',
        listingType: PropertyListingType.RENT,
        status: PropertyStatus.PUBLISHED,
        price: new Prisma.Decimal(32000),
      },
    } as never);

    const saveRes = await request(app)
      .post(`/api/tenant/saved-rentals/${RENTAL_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(saveRes.status).toBe(201);
    expect(saveRes.body.data.property.isAvailable).toBe(true);

    vi.spyOn(prisma.buyerFavourite, 'findMany').mockResolvedValueOnce([
      {
        id: 'fav-r-1',
        userId: TENANT_ID,
        propertyId: RENTAL_ID,
        createdAt: new Date('2026-12-31T03:00:00Z'),
        property: {
          id: RENTAL_ID,
          title: '2 BHK Indiranagar Suite',
          slug: 'indiranagar-suite',
          description: 'Furnished home',
          listingType: PropertyListingType.RENT,
          category: PropertyCategory.APARTMENT,
          status: PropertyStatus.PUBLISHED,
          price: new Prisma.Decimal(32000),
          builtUpArea: new Prisma.Decimal(1250),
          areaUnit: 'SQ_FT',
          bedrooms: 2,
          bathrooms: 2,
          addressLine: 'Indiranagar, Bengaluru',
          location: { city: 'Bengaluru', locality: 'Indiranagar' },
          images: [{ url: '/images/property-fallback.svg' }],
          amenities: [],
        },
      },
    ] as never);

    const listRes = await request(app)
      .get('/api/tenant/saved-rentals')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.count).toBe(1);
    expect(listRes.body.data.items[0].isAvailable).toBe(true);

    vi.spyOn(prisma.buyerFavourite, 'findUnique').mockResolvedValueOnce({
      id: 'fav-r-1',
      userId: TENANT_ID,
    } as never);
    const deleteSpy = vi
      .spyOn(prisma.buyerFavourite, 'delete')
      .mockResolvedValueOnce({ id: 'fav-r-1' } as never);

    const delRes = await request(app)
      .delete(`/api/tenant/saved-rentals/${RENTAL_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data).toEqual({ propertyId: RENTAL_ID });
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });
});
