import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const sub = randomUUID();
const auth = (role: 'SELLER' | 'BUYER') => 'Bearer ' + signAuthToken({ sub, role, email: 'user@example.com' });
const get = (endpoint: string) => request(app).get('/api/seller/' + endpoint).set('Authorization', auth('SELLER'));
const sale = {
  id: 's1', propertyId: 'p1', buyerId: 'b1', agreedAmount: new Prisma.Decimal('123456.78'),
  purchasedAt: new Date('2026-03-31T23:59:59.999Z'), buyer: { profile: null },
  property: { title: 'Garden Flat', location: { city: 'Pune' } },
};
const property = {
  id: 'p1', title: 'Garden Flat', status: 'PUBLISHED', archivedAt: null, viewsCount: 100,
  _count: { viewHistory: 4 }, enquiries: [
    { buyerId: 'b1', createdAt: new Date('2026-03-01') },
    { buyerId: 'b1', createdAt: new Date('2026-03-02') },
    { buyerId: 'b2', createdAt: new Date('2026-03-03') },
  ],
};

function fixture(properties: object[], sales: object[]) {
  const tx = {
    property: { findMany: vi.fn().mockResolvedValue(properties) },
    propertyPurchase: { findMany: vi.fn().mockResolvedValue(sales) },
  };
  vi.spyOn(prisma, '$transaction').mockImplementation(async callback => callback(tx as never));
  return tx;
}

afterEach(() => { vi.restoreAllMocks(); });

it.each(['sales-history', 'analytics', 'analytics/performance'])('protects %s', async route => {
  await request(app).get('/api/seller/' + route).expect(401);
  await request(app).get('/api/seller/' + route).set('Authorization', auth('BUYER')).expect(403);
  await get(route + '?sellerId=other').expect(400);
});

it.each(['from=2026-02-30', 'from=2026-04-02&to=2026-04-01', 'to=invalid'])('rejects %s', async query => {
  await get('analytics?' + query).expect(400);
});

it('counts only confirmed completed purchases for the authenticated seller, including the entire end date', async () => {
  const read = vi.spyOn(prisma.propertyPurchase, 'findMany').mockResolvedValue([
    sale, { ...sale, propertyId: 'p2', purchasedAt: new Date('2026-01-01'), agreedAmount: new Prisma.Decimal('0.22') },
  ] as never);
  const res = await get('sales-history?from=2026-01-01&to=2026-03-31').expect(200);
  expect(read.mock.calls[0][0]?.where).toMatchObject({
    sellerId: sub, seller: { role: 'SELLER', status: 'ACTIVE' },
    bookingStatus: 'CONFIRMED', purchaseStatus: 'COMPLETED', property: { listingType: 'SALE' },
    purchasedAt: { gte: new Date('2026-01-01'), lt: new Date('2026-04-01') },
  });
  expect(res.body.data).toMatchObject({
    totalRevenue: 123457, soldPropertyCount: 2,
    monthly: [{ month: '2026-01', sales: 1, revenue: 0.22 }, { month: '2026-03', sales: 1, revenue: 123456.78 }],
  });
  expect(res.body.data.items[0].buyerName).toBe('Buyer');
});

it('uses scoped view dates and matches buyer enquiries once per property', async () => {
  const tx = fixture([property, { ...property, id: 'p2', status: 'PENDING_APPROVAL', enquiries: [] }], [sale]);
  const res = await get('analytics?from=2026-03-01').expect(200);
  expect(tx.property.findMany.mock.calls[0][0]).toMatchObject({
    where: { ownerId: sub, owner: { status: 'ACTIVE' } },
    select: {
      _count: { select: { viewHistory: { where: { viewedAt: { gte: new Date('2026-03-01') } } } } },
      enquiries: { where: { createdAt: { gte: new Date('2026-03-01') } } },
    },
  });
  expect(tx.propertyPurchase.findMany.mock.calls[0][0].where).toMatchObject({
    sellerId: sub, purchaseStatus: 'COMPLETED', bookingStatus: 'CONFIRMED',
  });
  expect(res.body.data).toMatchObject({ activeListings: 1, pendingListings: 1, views: 8, enquiries: 3,
    converted: 1, conversionRate: 33.33, totalRevenue: 123456.78 });
});

it('ranks sales ahead of high-view properties and preserves lifetime counters', async () => {
  fixture([{ ...property, id: 'p2', viewsCount: 500 }, property], [sale]);
  const res = await get('analytics/performance').expect(200);
  expect(res.body.data.items).toMatchObject([{ propertyId: 'p1', revenue: 123456.78 }, { propertyId: 'p2', views: 500 }]);
});

it('does not attribute earlier sales or other buyers to the enquiry', async () => {
  fixture([property], [{ ...sale, purchasedAt: new Date('2026-01-01') }, { ...sale, buyerId: 'unknown' }]);
  const res = await get('analytics').expect(200);
  expect(res.body.data).toMatchObject({ conversionRate: 0, converted: 0, soldPropertyCount: 1 });
});

it('returns zero-safe metrics with no records', async () => {
  fixture([], []);
  const res = await get('analytics').expect(200);
  expect(res.body.data).toMatchObject({ totalRevenue: 0, soldPropertyCount: 0, views: 0, enquiries: 0,
    conversionRate: 0, monthly: [], performance: [] });
});
