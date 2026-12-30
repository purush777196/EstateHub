import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const path = '/api/seller/properties';
const sub = '00000000-0000-0000-0000-000000000002';
const auth = (role: 'SELLER' | 'BUYER') =>
  'Bearer ' + signAuthToken({ sub, email: 'seller@example.com', role });
const input = {
  title: 'Garden apartment', description: 'Ground floor with terrace',
  listingType: 'RENT', category: 'APARTMENT', price: 24500.25, builtUpArea: 900,
  bedrooms: 2, bathrooms: 1, addressLine: '10 Garden Road', city: 'Pune',
  state: 'Maharashtra', pincode: '411001', furnishing: 'UNFURNISHED', amenities: ['Parking'],
};

afterEach(() => { vi.restoreAllMocks(); });

it('requires a seller session for both methods', async () => {
  for (const method of ['get', 'post'] as const) {
    await request(app)[method](path).expect(401);
    await request(app)[method](path).set('Authorization', auth('BUYER')).expect(403);
  }
});

it.each([{ ownerId: sub }, { status: 'PUBLISHED' }, { isVerified: true },
  { price: 0 }, { price: -1 }, { price: 1.001 }, { price: 1e13 }, { price: '1000' },
  { builtUpArea: 0 }, { bathrooms: 0.5 }, { pincode: '012345' }, { amenities: ['Lift', 'lift'] },
])('rejects invalid or protected fields %o', async patch => {
  const create = vi.spyOn(prisma.property, 'create');
  await request(app).post(path).set('Authorization', auth('SELLER')).send({ ...input, ...patch }).expect(400);
  expect(create).not.toHaveBeenCalled();
});

it('creates only a draft with the authenticated owner and nested location and amenities', async () => {
  const create = vi.spyOn(prisma.property, 'create').mockResolvedValue({ status: 'DRAFT' } as never);
  await request(app).post(path).set('Authorization', auth('SELLER')).send(input).expect(201);
  expect(create.mock.calls[0][0].data).toMatchObject({
    owner: { connect: { id: sub, role: 'SELLER', status: 'ACTIVE' } }, status: 'DRAFT',
    price: input.price, listingType: 'RENT',
    location: { connectOrCreate: { create: { city: 'Pune', pincode: '411001' } } },
    amenities: { create: [{ amenity: { connectOrCreate: { where: { name: 'Parking' } } } }] },
  });
});

it('returns only the seller’s listings newest first', async () => {
  const read = vi.spyOn(prisma.property, 'findMany').mockResolvedValue([]);
  await request(app).get(path + '?ownerId=another').set('Authorization', auth('SELLER')).expect(200);
  expect(read.mock.calls[0][0]).toMatchObject({
    where: { ownerId: sub, archivedAt: null }, orderBy: { createdAt: 'desc' },
  });
});

it('blocks self-approval and requires an approved record before publishing', async () => {
  vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({ ownerId: sub } as never);
  const update = vi.spyOn(prisma.property, 'update').mockResolvedValue({} as never);
  const change = (status: string) => request(app).patch('/api/properties/abc/status')
    .set('Authorization', auth('SELLER')).send({ status });
  await change('APPROVED').expect(403);
  expect(update).not.toHaveBeenCalled();
  await change('PUBLISHED').expect(200);
  expect(update.mock.calls[0][0].where).toMatchObject({ ownerId: sub, status: 'APPROVED' });
});
