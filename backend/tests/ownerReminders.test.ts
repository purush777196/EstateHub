import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/overdue-rent';
const ownerId = '00000000-0000-0000-0000-000000000060';
const leaseId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const tenantId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub: ownerId, email: 'owner@example.com', role });

const mockLease = {
  id: leaseId,
  propertyId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  tenantId,
  applicantName: 'Kiran Rao',
  monthlyRent: 28000,
  moveInDate: new Date('2026-11-01'),
  property: { title: 'Oakwood Heights', location: { city: 'Hyderabad' } },
  tenant: { email: 'kiran@example.com' },
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('enforces PROPERTY_OWNER authorization', async () => {
  await request(app).get(basePath).expect(401);
  await request(app).post(`${basePath}/${leaseId}/remind`).send({ optInConfirmed: true }).expect(401);

  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
    await request(app).post(`${basePath}/${leaseId}/remind`).set('Authorization', auth(role))
      .send({ optInConfirmed: true }).expect(403);
  }
});

it('lists overdue rent balances scoped to the owner', async () => {
  vi.spyOn(prisma.rentalApplication, 'findMany').mockResolvedValue([mockLease] as never);

  const res = await request(app)
    .get(basePath)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);

  expect(res.body.data.summary.overdueCount).toBe(1);
  expect(res.body.data.summary.totalOverdueAmount).toBe(28000);
  expect(res.body.data.items[0].overdueAmount).toBe(28000);
});

it('requires tenant opt-in before sending a reminder', async () => {
  await request(app)
    .post(`${basePath}/${leaseId}/remind`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ optInConfirmed: false })
    .expect(400);
});

it('returns 404 when lease does not belong to owner', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue(null);

  await request(app)
    .post(`${basePath}/${leaseId}/remind`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ optInConfirmed: true })
    .expect(404);
});

it('prevents duplicate reminders for the same lease on the same day', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue(mockLease as never);
  vi.spyOn(prisma.notification, 'findFirst').mockResolvedValue({ id: 'existing-notif' } as never);
  const create = vi.spyOn(prisma.notification, 'create');

  await request(app)
    .post(`${basePath}/${leaseId}/remind`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ optInConfirmed: true })
    .expect(409);

  expect(create).not.toHaveBeenCalled();
});

it('sends an overdue rent reminder notification when allowed', async () => {
  vi.spyOn(prisma.rentalApplication, 'findFirst').mockResolvedValue(mockLease as never);
  vi.spyOn(prisma.notification, 'findFirst').mockResolvedValue(null);
  const create = vi.spyOn(prisma.notification, 'create').mockResolvedValue({
    id: 'notif-1',
    userId: tenantId,
    title: 'Overdue Rent Reminder',
    type: 'WARNING',
    createdAt: new Date(),
  } as never);

  const res = await request(app)
    .post(`${basePath}/${leaseId}/remind`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ optInConfirmed: true, message: 'Please settle rent by Friday.' })
    .expect(201);

  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      userId: tenantId,
      title: 'Overdue Rent Reminder',
      type: 'WARNING',
    }),
  }));
  expect(res.body.data.notification.id).toBe('notif-1');
});
