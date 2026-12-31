import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/tenants';
const ownerId = '00000000-0000-0000-0000-000000000030';
const tenantId = '44444444-4444-4444-8444-444444444444';
const propertyId = '55555555-5555-4555-8555-555555555555';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub: ownerId, email: 'owner@example.com', role });

const mockTenancy = {
  id: '66666666-6666-4666-8666-666666666666',
  tenantId,
  propertyId,
  applicantName: 'Aarav Sharma',
  applicantPhone: '+91 9876543210',
  employmentInfo: 'Software Engineer',
  moveInDate: new Date('2026-01-15'),
  leaseDurationMonths: 12,
  occupantsCount: 2,
  monthlyRent: 34000,
  status: 'APPROVED',
  createdAt: new Date('2026-01-01'),
  property: { id: propertyId, title: 'Emerald Crest 2BHK', location: { city: 'Hyderabad' } },
  tenant: {
    id: tenantId,
    email: 'aarav@example.com',
    phone: '+91 9876543210',
    profile: { fullName: 'Aarav Sharma' },
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated PROPERTY_OWNER for tenant directory and history', async () => {
  await request(app).get(basePath).expect(401);
  await request(app).get(`${basePath}/${tenantId}/history`).expect(401);

  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
    await request(app).get(`${basePath}/${tenantId}/history`).set('Authorization', auth(role)).expect(403);
  }
});

it('lists tenants scoped to the owner with search and status filters', async () => {
  const findMany = vi.spyOn(prisma.rentalApplication, 'findMany').mockResolvedValue([mockTenancy] as never);

  const res = await request(app)
    .get(`${basePath}?search=Aarav&status=APPROVED&propertyId=${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);

  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({
      ownerId,
      status: 'APPROVED',
      propertyId,
    }),
  }));
  expect(res.body.data).toHaveLength(1);
  expect(res.body.data[0].tenantName).toBe('Aarav Sharma');
  expect(res.body.data[0].monthlyRent).toBe(34000);
});

it('rejects invalid query params and invalid tenant UUIDs', async () => {
  await request(app)
    .get(`${basePath}?status=INVALID`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(400);

  await request(app)
    .get(`${basePath}/not-a-uuid/history`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(400);
});

it('returns authorized tenancy history for a tenant', async () => {
  const findMany = vi.spyOn(prisma.rentalApplication, 'findMany').mockResolvedValue([mockTenancy] as never);

  const res = await request(app)
    .get(`${basePath}/${tenantId}/history`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);

  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ ownerId, tenantId }),
  }));
  expect(res.body.data).toHaveLength(1);
  expect(res.body.data[0].propertyTitle).toBe('Emerald Crest 2BHK');
});

it('returns 404 when no tenancy history exists for the authenticated owner', async () => {
  vi.spyOn(prisma.rentalApplication, 'findMany').mockResolvedValue([]);

  await request(app)
    .get(`${basePath}/${tenantId}/history`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(404);
});
