import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/leases';
const ownerId = '00000000-0000-0000-0000-000000000070';
const leaseId = '12121212-1212-4121-8121-121212121212';
const tenantId = '34343434-3434-4343-8343-343434343434';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub: ownerId, email: 'owner@example.com', role });

const mockLease = {
  id: leaseId,
  propertyId: '56565656-5656-4565-8565-565656565656',
  tenantId,
  applicantName: 'Meera Iyer',
  monthlyRent: 32000,
  moveInDate: new Date('2026-01-01'),
  leaseDurationMonths: 12,
  status: 'APPROVED',
  property: { title: 'Meadow View 2BHK', location: { city: 'Hyderabad' } },
  tenant: { email: 'meera@example.com' },
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated PROPERTY_OWNER on all lease endpoints', async () => {
  await request(app).get(basePath).expect(401);
  await request(app).get(`${basePath}/${leaseId}/history`).expect(401);
  await request(app).patch(`${basePath}/${leaseId}/renewal`).send({ decision: 'APPROVED' }).expect(401);

  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
    await request(app).patch(`${basePath}/${leaseId}/renewal`).set('Authorization', auth(role))
      .send({ decision: 'APPROVED' }).expect(403);
  }
});

it('lists owner leases with computed end dates', async () => {
  vi.spyOn(prisma.rentalApplication, 'findMany').mockResolvedValue([mockLease] as never);

  const res = await request(app)
    .get(basePath)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);

  expect(res.body.data).toHaveLength(1);
  expect(res.body.data[0].monthlyRent).toBe(32000);
  expect(res.body.data[0].leaseDurationMonths).toBe(12);
  expect(res.body.data[0].endDate).toBeDefined();
});

it('returns 404 when lease does not belong to owner', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue(null);

  await request(app)
    .patch(`${basePath}/${leaseId}/renewal`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'APPROVED' })
    .expect(404);
});

it('approves a lease renewal, updates duration and rent, logs decision, and notifies tenant', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue(mockLease as never);

  const txUpdate = vi.fn().mockResolvedValue({
    id: leaseId,
    leaseDurationMonths: 24,
    monthlyRent: 35000,
    moveInDate: new Date('2026-01-01'),
  });
  const txAudit = vi.fn().mockResolvedValue({ id: 'audit-1' });
  const txNotify = vi.fn().mockResolvedValue({ id: 'notif-1' });

  vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: never) => {
    return (cb as (tx: unknown) => Promise<unknown>)({
      rentalApplication: { update: txUpdate },
      auditLog: { create: txAudit },
      notification: { create: txNotify },
    });
  });

  const res = await request(app)
    .patch(`${basePath}/${leaseId}/renewal`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'APPROVED', newDurationMonths: 12, newMonthlyRent: 35000, note: 'Renewed' })
    .expect(200);

  expect(txUpdate).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: leaseId },
    data: { leaseDurationMonths: 24, monthlyRent: 35000 },
  }));
  expect(txAudit).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      action: 'LEASE_RENEWAL_APPROVED',
      entityType: 'LEASE_RENEWAL',
      entityId: leaseId,
    }),
  }));
  expect(txNotify).toHaveBeenCalled();
  expect(res.body.data.leaseDurationMonths).toBe(24);
  expect(res.body.data.monthlyRent).toBe(35000);
});

it('rejects a lease renewal without modifying lease terms and records decision history', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue(mockLease as never);

  const txUpdate = vi.fn();
  const txAudit = vi.fn().mockResolvedValue({ id: 'audit-2' });
  const txNotify = vi.fn().mockResolvedValue({ id: 'notif-2' });

  vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: never) => {
    return (cb as (tx: unknown) => Promise<unknown>)({
      rentalApplication: { update: txUpdate },
      auditLog: { create: txAudit },
      notification: { create: txNotify },
    });
  });

  const res = await request(app)
    .patch(`${basePath}/${leaseId}/renewal`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'REJECTED', note: 'Owner moving in' })
    .expect(200);

  expect(txUpdate).not.toHaveBeenCalled();
  expect(txAudit).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ action: 'LEASE_RENEWAL_REJECTED' }),
  }));
  expect(res.body.data.decision).toBe('REJECTED');
  expect(res.body.data.leaseDurationMonths).toBe(12);
});
