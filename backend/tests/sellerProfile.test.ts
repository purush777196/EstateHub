import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const path = '/api/seller/profile';
const sub = '00000000-0000-0000-0000-000000000002';
const auth = (role: 'SELLER' | 'BUYER') =>
  'Bearer ' + signAuthToken({ sub, email: 'seller@example.com', role });
const input = {
  fullName: 'Test Seller', phone: '+91 9876543210', sellerType: 'Individual',
  companyName: '', city: 'Pune', state: 'Maharashtra', bio: '', address: '', avatarUrl: '',
};

afterEach(() => { vi.restoreAllMocks(); });

it('requires an authenticated seller for both methods', async () => {
  for (const method of ['get', 'put'] as const) {
    await request(app)[method](path).expect(401);
    await request(app)[method](path).set('Authorization', auth('BUYER')).expect(403);
  }
});

it.each([{ userId: 'another' }, { emailVerified: true }, { approvalStatus: 'APPROVED' },
  { phone: '--------' }, { sellerType: 'ADMIN' }, { avatarUrl: 'javascript:alert(1)' },
])('rejects invalid or protected fields %o', async patch => {
  const update = vi.spyOn(prisma.user, 'update');
  await request(app).put(path).set('Authorization', auth('SELLER')).send({ ...input, ...patch }).expect(400);
  expect(update).not.toHaveBeenCalled();
});

it('scopes both the nested upsert and subsequent read to the token subject', async () => {
  const { phone, ...profile } = input;
  const record = { phone, profile };
  const update = vi.spyOn(prisma.user, 'update').mockResolvedValue(record as never);
  const read = vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(record as never);
  const where = { id: sub, role: 'SELLER', status: 'ACTIVE', archivedAt: null };
  await request(app).put(path).set('Authorization', auth('SELLER')).send(input).expect(200);
  expect(update).toHaveBeenCalledWith(expect.objectContaining({
    where, data: { phone, profile: { upsert: { create: profile, update: profile } } },
  }));
  const response = await request(app).get(path).set('Authorization', auth('SELLER')).expect(200);
  expect(read).toHaveBeenCalledWith(expect.objectContaining({ where }));
  expect(response.body.data).toEqual(input);
});
