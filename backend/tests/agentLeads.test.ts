import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/agent/leads';
const agentId = '00000000-0000-0000-0000-000000000110';
const leadId = '90909090-9090-4909-8909-909090909090';

const auth = (role: 'AGENT' | 'BUYER' | 'SELLER' | 'PROPERTY_OWNER') =>
  'Bearer ' + signAuthToken({ sub: agentId, email: 'agent@example.com', role });

const validLead = {
  name: 'Priya Nair',
  phone: '+91 9876543210',
  email: 'priya@example.com',
  source: 'REFERRAL',
  priority: 'HIGH',
  notes: 'Interested in 3BHK villa',
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated AGENT on all lead endpoints', async () => {
  await request(app).get(basePath).expect(401);
  await request(app).post(basePath).send(validLead).expect(401);
  await request(app).patch(`${basePath}/${leadId}`).send({ priority: 'LOW' }).expect(401);
  await request(app).delete(`${basePath}/${leadId}`).expect(401);

  for (const role of ['BUYER', 'SELLER', 'PROPERTY_OWNER'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
  }
});

it('rejects invalid lead payloads', async () => {
  await request(app)
    .post(basePath)
    .set('Authorization', auth('AGENT'))
    .send({ ...validLead, email: 'bad-email' })
    .expect(400);

  await request(app)
    .post(basePath)
    .set('Authorization', auth('AGENT'))
    .send({ ...validLead, priority: 'URGENT' })
    .expect(400);
});

it('creates, lists, updates, and deletes leads scoped to the authenticated agent', async () => {
  const create = vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({
    id: 'log-1',
    createdAt: new Date(),
  } as never);
  vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
    {
      entityId: leadId,
      actorId: agentId,
      metadata: { ...validLead, deleted: false },
      createdAt: new Date(),
    },
  ] as never);
  vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue({
    entityId: leadId,
    actorId: agentId,
    metadata: { ...validLead, deleted: false },
    createdAt: new Date(),
  } as never);

  await request(app)
    .post(basePath)
    .set('Authorization', auth('AGENT'))
    .send(validLead)
    .expect(201);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ actorId: agentId, entityType: 'AGENT_LEAD', action: 'LEAD_CREATED' }),
  }));

  const listed = await request(app)
    .get(basePath)
    .set('Authorization', auth('AGENT'))
    .expect(200);
  expect(listed.body.data).toHaveLength(1);
  expect(listed.body.data[0].name).toBe('Priya Nair');

  const updated = await request(app)
    .patch(`${basePath}/${leadId}`)
    .set('Authorization', auth('AGENT'))
    .send({ priority: 'LOW' })
    .expect(200);
  expect(updated.body.data.priority).toBe('LOW');

  const deleted = await request(app)
    .delete(`${basePath}/${leadId}`)
    .set('Authorization', auth('AGENT'))
    .expect(200);
  expect(deleted.body.data).toEqual({ id: leadId, deleted: true });
});

it('returns 404 when accessing another agent lead', async () => {
  vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue(null);
  await request(app)
    .delete(`${basePath}/${leadId}`)
    .set('Authorization', auth('AGENT'))
    .expect(404);
});
