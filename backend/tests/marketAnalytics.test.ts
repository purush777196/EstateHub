import {
  Prisma,
  PropertyCategory,
  PropertyListingType,
  PropertyStatus,
} from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const ANALYTICS_MANAGER_ID = '00000000-0000-0000-0000-000000000051';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';

function buildPublishedRow(
  id: string,
  overrides: Partial<{
    category: PropertyCategory;
    listingType: PropertyListingType;
    price: number;
    city: string;
    state: string;
    createdAt: string;
    status: PropertyStatus;
    archivedAt: Date | null;
  }> = {},
) {
  return {
    id,
    category: overrides.category ?? PropertyCategory.APARTMENT,
    listingType: overrides.listingType ?? PropertyListingType.SALE,
    price: new Prisma.Decimal(overrides.price ?? 8500000),
    createdAt: new Date(`${overrides.createdAt ?? '2026-11-15'}T08:00:00.000Z`),
    location: {
      city: overrides.city ?? 'Hyderabad',
      state: overrides.state ?? 'Telangana',
    },
    ...(overrides.status !== undefined ? { status: overrides.status } : {}),
    ...(overrides.archivedAt !== undefined
      ? { archivedAt: overrides.archivedAt }
      : {}),
  };
}

describe('PR 101 – Property Market Analytics API (/api/analytics/*)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), analytics manager role authorization (403), and date range Zod validation (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/analytics/market-overview')).status).toBe(401);
    expect((await request(app).get('/api/analytics/property-distribution')).status).toBe(401);
    expect((await request(app).get('/api/analytics/market-trends')).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    expect(
      (
        await request(app)
          .get('/api/analytics/market-overview')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/analytics/property-distribution')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/analytics/market-trends')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const analyticsToken = signAuthToken({
      sub: ANALYTICS_MANAGER_ID,
      email: 'analytics@estatehub.demo',
      role: 'ANALYTICS_MANAGER',
    });

    const badDateRes = await request(app)
      .get('/api/analytics/market-overview?startDate=2027-02-10&endDate=2027-01-01')
      .set('Authorization', `Bearer ${analyticsToken}`);
    expect(badDateRes.status).toBe(400);
  });

  it('computes overview, separate sale/rent averages, distribution, and monthly trends while excluding non-published rows', async () => {
    const app = createApp();
    const analyticsToken = signAuthToken({
      sub: ANALYTICS_MANAGER_ID,
      email: 'analytics@estatehub.demo',
      role: 'ANALYTICS_MANAGER',
    });

    const findManySpy = vi.spyOn(prisma.property, 'findMany').mockResolvedValue([
      buildPublishedRow('prop-1', {
        category: PropertyCategory.VILLA,
        listingType: PropertyListingType.SALE,
        price: 20000000,
        city: 'Hyderabad',
        state: 'Telangana',
        createdAt: '2026-11-10',
      }),
      buildPublishedRow('prop-2', {
        category: PropertyCategory.APARTMENT,
        listingType: PropertyListingType.SALE,
        price: 10000000,
        city: 'Hyderabad',
        state: 'Telangana',
        createdAt: '2026-12-05',
      }),
      buildPublishedRow('prop-3', {
        category: PropertyCategory.APARTMENT,
        listingType: PropertyListingType.RENT,
        price: 45000,
        city: 'Bengaluru',
        state: 'Karnataka',
        createdAt: '2026-12-18',
      }),
      // Defensive check: archived/draft rows excluded if ever returned
      buildPublishedRow('prop-hidden', {
        status: PropertyStatus.DRAFT,
        price: 99000000,
      }),
      buildPublishedRow('prop-archived', {
        archivedAt: new Date(),
        price: 88000000,
      }),
    ] as never);

    const overviewRes = await request(app)
      .get('/api/analytics/market-overview')
      .set('Authorization', `Bearer ${analyticsToken}`);

    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.overview).toEqual({
      totalPublishedProperties: 3,
      totalSaleProperties: 2,
      totalRentalProperties: 1,
      averageSellingPrice: 15000000,
      averageMonthlyRentalPrice: 45000,
    });
    expect(overviewRes.body.data.topLocations[0]).toMatchObject({
      city: 'Hyderabad',
      totalCount: 2,
      saleCount: 2,
      rentCount: 0,
      averageSalePrice: 15000000,
    });

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: PropertyStatus.PUBLISHED,
          archivedAt: null,
        }),
      }),
    );

    const distRes = await request(app)
      .get('/api/analytics/property-distribution')
      .set('Authorization', `Bearer ${analyticsToken}`);

    expect(distRes.status).toBe(200);
    expect(distRes.body.data.totalPublishedProperties).toBe(3);
    expect(distRes.body.data.byCategory).toEqual([
      expect.objectContaining({
        category: 'APARTMENT',
        totalCount: 2,
        saleCount: 1,
        rentCount: 1,
      }),
      expect.objectContaining({
        category: 'VILLA',
        totalCount: 1,
        saleCount: 1,
        rentCount: 0,
      }),
    ]);

    const trendsRes = await request(app)
      .get('/api/analytics/market-trends')
      .set('Authorization', `Bearer ${analyticsToken}`);

    expect(trendsRes.status).toBe(200);
    expect(trendsRes.body.data.items).toEqual([
      {
        period: '2026-11',
        totalAdded: 1,
        saleAdded: 1,
        rentAdded: 0,
        cumulativeListings: 1,
      },
      {
        period: '2026-12',
        totalAdded: 2,
        saleAdded: 1,
        rentAdded: 1,
        cumulativeListings: 3,
      },
    ]);
  });

  it('handles empty datasets cleanly with zero values instead of NaN or errors', async () => {
    const app = createApp();
    const analyticsToken = signAuthToken({
      sub: ANALYTICS_MANAGER_ID,
      email: 'analytics@estatehub.demo',
      role: 'ANALYTICS_MANAGER',
    });

    vi.spyOn(prisma.property, 'findMany').mockResolvedValue([] as never);

    const overviewRes = await request(app)
      .get('/api/analytics/market-overview')
      .set('Authorization', `Bearer ${analyticsToken}`);

    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.overview).toEqual({
      totalPublishedProperties: 0,
      totalSaleProperties: 0,
      totalRentalProperties: 0,
      averageSellingPrice: 0,
      averageMonthlyRentalPrice: 0,
    });
    expect(overviewRes.body.data.topLocations).toEqual([]);
  });
});
