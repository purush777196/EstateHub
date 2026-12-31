import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/maintenance';
const ownerId = '00000000-0000-0000-0000-000000000080';
const reqId = '78787878-7878-4787-8787-787878787878';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub: ownerId, email: 'owner@example.com', role });

const openLog = {
  id: 'log-1',
  actorId: ownerId,
  entityType: 'MAINTENANCE_REQUEST',
  entityId: reqId,
  metadata: { status: 'OPEN', title: 'Leaking Pipe', propertyTitle: 'Lakeview 3BHK' },
  createdAt: new Date('2026-12-01'),
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated PROPERTY_OWNER', async () => {
  await request(app).get(basePath).expect(401);
  await request(app).patch(`${basePath}/${reqId}/assign`).send({ assignedTo: 'Ramesh' }).expect(401);
  await request(app).patch(`${basePath}/${reqId}/status`).send({ status: 'IN_PROGRESS' }).expect(401);

  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
  }
});

it('lists latest maintenance request states for the owner', async () => {
  vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([openLog] as never);

  const res = await request(app)
    .get(basePath)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);

  expect(res.body.data).toHaveLength(1);
  expect(res.body.data[0].status).toBe('OPEN');
  expect(res.body.data[0].title).toBe('Leaking Pipe');
});

it('assigns an OPEN maintenance request to personnel', async () => {
  vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue(openLog as never);
  const create = vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ id: 'log-2' } as never);

  const res = await request(app)
    .patch(`${basePath}/${reqId}/assign`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ assignedTo: 'Ramesh Plumber', contactPhone: '+91 9876543210' })
    .expect(200);

  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      actorId: ownerId,
      action: 'MAINTENANCE_ASSIGNED',
      entityId: reqId,
    }),
  }));
  expect(res.body.data.status).toBe('ASSIGNED');
  expect(res.body.data.assignedTo).toBe('Ramesh Plumber');
});

it('rejects invalid status transitions', async () => {
  vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue({
    ...openLog,
    metadata: { status: 'RESOLVED', title: 'Fixed' },
  } as never);
  const create = vi.spyOn(prisma.auditLog, 'create');

  await request(app)
    .patch(`${basePath}/${reqId}/status`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ status: 'IN_PROGRESS' })
    .expect(409);

  expect(create).not.toHaveBeenCalled();
});

it('allows valid status transitions', async () => {
  vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue({
    ...openLog,
    metadata: { status: 'ASSIGNED', title: 'Leaking Pipe', assignedTo: 'Ramesh Plumber' },
  } as never);
  const create = vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ id: 'log-3' } as never);

  const res = await request(app)
    .patch(`${basePath}/${reqId}/status`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ status: 'RESOLVED', note: 'Pipe replaced' })
    .expect(200);

  expect(create).toHaveBeenCalled();
  expect(res.body.data.status).toBe('RESOLVED');
});
