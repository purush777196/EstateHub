import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/applications';
const ownerId = '00000000-0000-0000-0000-000000000040';
const appId = '77777777-7777-4777-8777-777777777777';
const propertyId = '88888888-8888-4888-8888-888888888888';
const tenantId = '99999999-9999-4999-8999-999999999999';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub: ownerId, email: 'owner@example.com', role });

const mockApp = {
  id: appId,
  propertyId,
  tenantId,
  applicantName: 'Neha Verma',
  applicantPhone: '+91 9876543211',
  employmentInfo: 'Product Manager',
  moveInDate: new Date('2026-02-01'),
  leaseDurationMonths: 12,
  occupantsCount: 1,
  monthlyRent: 30000,
  message: 'Looking for a long-term stay.',
  status: 'SUBMITTED',
  createdAt: new Date('2026-01-05'),
  updatedAt: new Date('2026-01-05'),
  property: { id: propertyId, title: 'Skyline Residency', location: { city: 'Hyderabad' } },
  tenant: { id: tenantId, email: 'neha@example.com' },
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated PROPERTY_OWNER for all endpoints', async () => {
  await request(app).get(basePath).expect(401);
  await request(app).get(`${basePath}/${appId}`).expect(401);
  await request(app).patch(`${basePath}/${appId}/decision`).send({ decision: 'APPROVED' }).expect(401);

  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
    await request(app).patch(`${basePath}/${appId}/decision`).set('Authorization', auth(role))
      .send({ decision: 'APPROVED' }).expect(403);
  }
});

it('rejects invalid decisions and unknown fields', async () => {
  await request(app)
    .patch(`${basePath}/${appId}/decision`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'PENDING' })
    .expect(400);

  await request(app)
    .patch(`${basePath}/${appId}/decision`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'APPROVED', ownerId: 'other' })
    .expect(400);
});

it('returns 404 when reviewing another owner application', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue(null);
  await request(app)
    .patch(`${basePath}/${appId}/decision`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'APPROVED' })
    .expect(404);
});

it('prevents duplicate decisions on already finalized applications', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue({
    id: appId,
    propertyId,
    tenantId,
    status: 'APPROVED',
    property: { title: 'Skyline Residency' },
  } as never);

  await request(app)
    .patch(`${basePath}/${appId}/decision`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'REJECTED' })
    .expect(409);
});

it('approves an application, marks property RENTED, and notifies the tenant', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue({
    id: appId,
    propertyId,
    tenantId,
    status: 'SUBMITTED',
    property: { title: 'Skyline Residency' },
  } as never);

  const txUpdateApp = vi.fn().mockResolvedValue({ ...mockApp, status: 'APPROVED' });
  const txUpdateProp = vi.fn().mockResolvedValue({ id: propertyId, status: 'RENTED' });
  const txCreateNotification = vi.fn().mockResolvedValue({ id: 'notif-1' });

  vi.spyOn(prisma, '$transaction').mockImplementation(async (callback: never) => {
    return (callback as (tx: unknown) => Promise<unknown>)({
      rentalApplication: { update: txUpdateApp },
      property: { update: txUpdateProp },
      notification: { create: txCreateNotification },
    });
  });

  const res = await request(app)
    .patch(`${basePath}/${appId}/decision`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'APPROVED', note: 'Welcome aboard!' })
    .expect(200);

  expect(res.body.data.status).toBe('APPROVED');
  expect(txUpdateApp).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: appId },
    data: { status: 'APPROVED' },
  }));
  expect(txUpdateProp).toHaveBeenCalledWith({
    where: { id: propertyId },
    data: { status: 'RENTED' },
  });
  expect(txCreateNotification).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      userId: tenantId,
      type: 'SUCCESS',
    }),
  }));
});

it('rejects an application without changing property status and notifies the tenant', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue({
    id: appId,
    propertyId,
    tenantId,
    status: 'UNDER_REVIEW',
    property: { title: 'Skyline Residency' },
  } as never);

  const txUpdateApp = vi.fn().mockResolvedValue({ ...mockApp, status: 'REJECTED' });
  const txUpdateProp = vi.fn();
  const txCreateNotification = vi.fn().mockResolvedValue({ id: 'notif-2' });

  vi.spyOn(prisma, '$transaction').mockImplementation(async (callback: never) => {
    return (callback as (tx: unknown) => Promise<unknown>)({
      rentalApplication: { update: txUpdateApp },
      property: { update: txUpdateProp },
      notification: { create: txCreateNotification },
    });
  });

  const res = await request(app)
    .patch(`${basePath}/${appId}/decision`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ decision: 'REJECTED' })
    .expect(200);

  expect(res.body.data.status).toBe('REJECTED');
  expect(txUpdateProp).not.toHaveBeenCalled();
  expect(txCreateNotification).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      userId: tenantId,
      type: 'INFO',
    }),
  }));
});
