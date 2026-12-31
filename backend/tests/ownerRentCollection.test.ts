import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/rent-collection';
const ownerId = '00000000-0000-0000-0000-000000000050';
const propertyId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const tenantId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub: ownerId, email: 'owner@example.com', role });

const mockLease = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  propertyId,
  tenantId,
  applicantName: 'Rohan Mehta',
  monthlyRent: 40000,
  moveInDate: new Date('2026-01-01'),
  leaseDurationMonths: 12,
  status: 'APPROVED',
  property: { id: propertyId, title: 'Lakeview 3BHK', location: { city: 'Hyderabad' } },
  tenant: { id: tenantId, email: 'rohan@example.com' },
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated PROPERTY_OWNER', async () => {
  await request(app).get(basePath).expect(401);
  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
  }
});

it('rejects invalid query parameters', async () => {
  await request(app)
    .get(`${basePath}?propertyId=invalid`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(400);
});

it('returns owner-scoped rent due, paid, and outstanding summary', async () => {
  const findMany = vi.spyOn(prisma.rentalApplication, 'findMany').mockResolvedValue([mockLease] as never);

  const res = await request(app)
    .get(`${basePath}?propertyId=${propertyId}&tenantId=${tenantId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);

  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({
      ownerId,
      status: 'APPROVED',
      propertyId,
      tenantId,
    }),
  }));
  expect(res.body.data.summary).toEqual({
    activeLeases: 1,
    totalRentDue: 40000,
    totalRentPaid: 0,
    totalOutstanding: 40000,
  });
  expect(res.body.data.items[0].paymentStatus).toBe('PENDING');
  expect(res.body.data.items[0].outstanding).toBe(40000);
});
