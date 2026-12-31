import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const path = '/api/owner/profile';
const sub = '00000000-0000-0000-0000-000000000003';
const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub, email: 'owner@example.com', role });

const input = {
  fullName: 'Test Owner',
  phone: '+91 9876543210',
  companyName: 'Apex Rentals',
  reraId: 'RERA-TS-2026-001',
  address: '12 Jubilee Hills',
  city: 'Hyderabad',
  state: 'Telangana',
  avatarUrl: '',
  bio: 'Residential property owner.',
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated property owner for GET, POST, and PUT', async () => {
  for (const method of ['get', 'post', 'put'] as const) {
    await request(app)[method](path).expect(401);
    await request(app)[method](path).set('Authorization', auth('BUYER')).expect(403);
    await request(app)[method](path).set('Authorization', auth('SELLER')).expect(403);
    await request(app)[method](path).set('Authorization', auth('TENANT')).expect(403);
  }
});

it.each([
  { userId: 'another-owner-id' },
  { role: 'SUPER_ADMIN' },
  { emailVerified: true },
  { phone: '--------' },
  { avatarUrl: 'javascript:alert(1)' },
  { fullName: 'A' },
])('rejects invalid or protected fields %o', async patch => {
  const update = vi.spyOn(prisma.user, 'update');
  await request(app)
    .put(path)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ ...input, ...patch })
    .expect(400);
  expect(update).not.toHaveBeenCalled();
});

it('scopes profile create, update, and read strictly to the authenticated owner', async () => {
  const { phone, ...profile } = input;
  const record = { phone, email: 'owner@example.com', profile };
  const update = vi.spyOn(prisma.user, 'update').mockResolvedValue(record as never);
  const read = vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(record as never);
  const where = { id: sub, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null };

  const created = await request(app)
    .post(path)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send(input)
    .expect(201);
  expect(update).toHaveBeenCalledWith(expect.objectContaining({
    where,
    data: { phone, profile: { upsert: { create: profile, update: profile } } },
  }));
  expect(created.body.data).toEqual(input);

  await request(app)
    .put(path)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send(input)
    .expect(200);

  const response = await request(app)
    .get(path)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);
  expect(read).toHaveBeenCalledWith(expect.objectContaining({ where }));
  expect(response.body.data).toEqual(input);
});
