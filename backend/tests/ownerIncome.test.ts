import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/income-summary';
const ownerId = '00000000-0000-0000-0000-000000000090';
const propA = '11111111-2222-4333-8444-555555555555';
const propB = '22222222-3333-4444-8555-666666666666';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub: ownerId, email: 'owner@example.com', role });

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated PROPERTY_OWNER', async () => {
  await request(app).get(basePath).expect(401);
  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
  }
});

it('rejects invalid propertyId query parameter', async () => {
  await request(app)
    .get(`${basePath}?propertyId=not-a-uuid`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(400);
});

it('calculates total and property-wise rental income, expenses, and net income', async () => {
  vi.spyOn(prisma.property, 'findMany').mockResolvedValue([
    { id: propA, title: 'Emerald Crest', location: { city: 'Hyderabad' } },
    { id: propB, title: 'Oakwood Heights', location: { city: 'Pune' } },
  ] as never);

  vi.spyOn(prisma.rentalApplication, 'findMany').mockResolvedValue([
    { propertyId: propA, monthlyRent: 40000 },
    { propertyId: propB, monthlyRent: 25000 },
  ] as never);

  vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
    { entityId: propA, metadata: { propertyId: propA, amount: 5000 } },
    { entityId: propB, metadata: { propertyId: propB, amount: 3000 } },
  ] as never);

  const res = await request(app)
    .get(basePath)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);

  expect(res.body.data.summary).toEqual({
    propertyCount: 2,
    totalRentalIncome: 65000,
    totalExpenses: 8000,
    netIncome: 57000,
  });
  expect(res.body.data.properties[0]).toEqual({
    propertyId: propA,
    propertyTitle: 'Emerald Crest',
    city: 'Hyderabad',
    rentalIncome: 40000,
    expenses: 5000,
    netIncome: 35000,
  });
});
