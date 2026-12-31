import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const path = '/api/agent/profile';
const sub = '00000000-0000-0000-0000-000000000100';
const auth = (role: 'AGENT' | 'SELLER' | 'BUYER' | 'PROPERTY_OWNER') =>
  'Bearer ' + signAuthToken({ sub, email: 'agent@example.com', role });

const input = {
  fullName: 'Vikram Singh',
  phone: '+91 9876543210',
  qualifications: 'RERA Certified Broker, 8 years experience',
  companyName: 'Singh Realty',
  reraId: 'RERA-TS-AG-101',
  city: 'Hyderabad',
  state: 'Telangana',
  avatarUrl: '',
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated AGENT for GET and PUT', async () => {
  for (const method of ['get', 'put'] as const) {
    await request(app)[method](path).expect(401);
    await request(app)[method](path).set('Authorization', auth('BUYER')).expect(403);
    await request(app)[method](path).set('Authorization', auth('SELLER')).expect(403);
    await request(app)[method](path).set('Authorization', auth('PROPERTY_OWNER')).expect(403);
  }
});

it.each([
  { userId: 'another' },
  { role: 'SUPER_ADMIN' },
  { phone: '--------' },
  { avatarUrl: 'javascript:alert(1)' },
  { fullName: 'A' },
])('rejects invalid or protected fields %o', async patch => {
  const update = vi.spyOn(prisma.user, 'update');
  await request(app)
    .put(path)
    .set('Authorization', auth('AGENT'))
    .send({ ...input, ...patch })
    .expect(400);
  expect(update).not.toHaveBeenCalled();
});

it('scopes profile update and retrieval to the authenticated agent', async () => {
  const { phone, qualifications, ...rest } = input;
  const profileData = { ...rest, bio: qualifications };
  const record = { phone, email: 'agent@example.com', profile: profileData };
  const update = vi.spyOn(prisma.user, 'update').mockResolvedValue(record as never);
  const read = vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(record as never);
  const where = { id: sub, role: 'AGENT', status: 'ACTIVE', archivedAt: null };

  await request(app).put(path).set('Authorization', auth('AGENT')).send(input).expect(200);
  expect(update).toHaveBeenCalledWith(expect.objectContaining({
    where,
    data: { phone, profile: { upsert: { create: profileData, update: profileData } } },
  }));

  const response = await request(app).get(path).set('Authorization', auth('AGENT')).expect(200);
  expect(read).toHaveBeenCalledWith(expect.objectContaining({ where }));
  expect(response.body.data).toEqual({ email: 'agent@example.com', ...input });
});
