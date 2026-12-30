import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const id = '00000000-0000-4000-8000-000000000001';
const sub = '00000000-0000-4000-8000-000000000002';
const path = '/api/seller/properties/' + id;
const auth = (role: 'SELLER' | 'BUYER') =>
  'Bearer ' + signAuthToken({ sub, email: 'seller@example.com', role });
const patch = (body: object) => request(app).patch(path).set('Authorization', auth('SELLER')).send(body);
const history = () => request(app).get(path + '/history').set('Authorization', auth('SELLER'));

function mockTransaction(status: string | null = 'DRAFT') {
  const item = {
    id, status, ownerId: sub, price: '9000', builtUpArea: '500', updatedAt: new Date(),
    location: { city: 'Pune', state: 'Maharashtra', pincode: '411001' },
    amenities: [{ amenity: { name: 'Lift' } }],
  };
  const tx = {
    property: {
      findFirst: vi.fn().mockResolvedValue(status ? item : null),
      update: vi.fn().mockResolvedValue({ ...item, price: '10000' }),
    },
    auditLog: { create: vi.fn().mockResolvedValue({}), findMany: vi.fn().mockResolvedValue([]) },
  };
  vi.spyOn(prisma, '$transaction').mockImplementation(async callback => callback(tx as never));
  return tx;
}

afterEach(() => { vi.restoreAllMocks(); });

it('requires an authenticated seller for edits and history', async () => {
  for (const call of [() => request(app).patch(path), () => request(app).get(path + '/history')]) {
    await call().expect(401);
    await call().set('Authorization', auth('BUYER')).expect(403);
  }
});

it.each([{}, { ownerId: sub }, { status: 'APPROVED' }, { isVerified: true },
  { price: -5 }, { bedrooms: 2.5 }, { amenities: ['Lift', 'lift'] }, { pincode: '000000' },
])('rejects invalid changes %o before opening a transaction', async body => {
  mockTransaction();
  await patch(body).expect(400);
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it('scopes both endpoints to the active owner', async () => {
  const tx = mockTransaction(null);
  await patch({ price: 10000 }).expect(404);
  await history().expect(404);
  for (const [args] of tx.property.findFirst.mock.calls) {
    expect(args.where).toMatchObject({ id, ownerId: sub, owner: { role: 'SELLER', status: 'ACTIVE' } });
  }
  expect(tx.property.findFirst.mock.calls[0][0].where.archivedAt).toBeNull();
  expect(tx.property.findFirst.mock.calls[1][0].where.OR).toEqual([{ archivedAt: null }, { status: 'ARCHIVED' }]);
  expect(tx.auditLog.findMany).not.toHaveBeenCalled();
  expect(tx.property.update).not.toHaveBeenCalled();
});

it.each(['PUBLISHED', 'APPROVED', 'PENDING_APPROVAL', 'ARCHIVED'])('locks %s listings', async status => {
  const tx = mockTransaction(status);
  await patch({ price: 10000 }).expect(409);
  expect(tx.property.update).not.toHaveBeenCalled();
});

it('updates relations and records only changed fields in the same transaction', async () => {
  const tx = mockTransaction('REJECTED');
  await patch({ price: 10000, builtUpArea: 500, pincode: '411002', amenities: [] }).expect(200);
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  expect(tx.property.update.mock.calls[0][0]).toMatchObject({
    where: { id, ownerId: sub, status: 'REJECTED' },
    data: { location: { connectOrCreate: { create: { pincode: '411002' } } }, amenities: { deleteMany: {}, create: [] } },
  });
  expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({
    actorId: sub, entityId: id, metadata: { changes: expect.arrayContaining([
      { field: 'price', previous: 9000, updated: 10000 },
      { field: 'pincode', previous: '411001', updated: '411002' },
      { field: 'amenities', previous: ['Lift'], updated: [] },
    ]) },
  });
  expect(tx.auditLog.create.mock.calls[0][0].data.metadata.changes).toHaveLength(3);
});

it('propagates audit failure out of the transaction callback', async () => {
  const tx = mockTransaction();
  tx.auditLog.create.mockRejectedValue(new Error('audit unavailable'));
  await patch({ price: 10000 }).expect(500);
  expect(tx.property.update).toHaveBeenCalledOnce();
  await expect(vi.mocked(prisma.$transaction).mock.results[0].value).rejects.toThrow('audit unavailable');
});

it('returns newest changes first without exposing unrelated logs', async () => {
  const tx = mockTransaction('PUBLISHED');
  await history().expect(200);
  expect(tx.auditLog.findMany.mock.calls[0][0]).toMatchObject({
    where: { actorId: sub, entityId: id, action: 'PROPERTY_UPDATED' },
    orderBy: { createdAt: 'desc' }, select: { createdAt: true, metadata: true },
  });
});
