import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const id = randomUUID();
const ownerId = randomUUID();
const admin = randomUUID();
const path = '/api/seller/properties/' + id;
const statusPath = '/api/properties/' + id + '/status';
const auth = (role: 'SELLER' | 'BUYER' | 'SUPER_ADMIN', sub = ownerId) =>
  'Bearer ' + signAuthToken({ sub, email: 'user@example.com', role });
const token = auth('SELLER');
const submit = () => request(app).post(path + '/submit').set('Authorization', token);
const read = (kind: string) => request(app).get(path + '/approval-' + kind).set('Authorization', token);
const decide = (status: string, reason?: string, reviewer = admin) =>
  request(app).patch(statusPath).set('Authorization', auth('SUPER_ADMIN', reviewer)).send({ status, reason });

function fixture(status: string | null = 'DRAFT') {
  const item = {
    id, ownerId, status, title: 'Garden home', description: 'Near the station', category: 'APARTMENT',
    listingType: 'SALE', price: '2000000', builtUpArea: '1200', bedrooms: 2, bathrooms: 1,
    furnishing: 'FURNISHED', amenities: [], location: { city: 'Pune', state: 'Maharashtra', pincode: '411001' },
    addressLine: '123 Mill Road', images: [{ id: randomUUID() }], updatedAt: new Date(),
  };
  const tx = {
    property: {
      findFirst: vi.fn().mockResolvedValue(status ? item : null),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ ...item, status: 'PENDING_APPROVAL' }),
    },
    auditLog: { create: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
  };
  vi.spyOn(prisma, '$transaction').mockImplementation(async callback => callback(tx as never));
  return { tx, item };
}
afterEach(() => { vi.restoreAllMocks(); });

it('requires authenticated sellers on all three routes', async () => {
  for (const make of [() => request(app).post(path + '/submit'),
    () => request(app).get(path + '/approval-status'), () => request(app).get(path + '/approval-history')]) {
    await make().expect(401);
    await make().set('Authorization', auth('BUYER')).expect(403);
  }
  await submit().send({ status: 'APPROVED' }).expect(400);
});

it('scopes reads and writes to the active owner', async () => {
  const { tx } = fixture(null);
  await submit().expect(404);
  await read('history').expect(404);
  await read('status').expect(404);
  for (const [args] of tx.property.findFirst.mock.calls) {
    expect(args.where).toMatchObject({ id, ownerId, owner: { role: 'SELLER', status: 'ACTIVE' } });
  }
  expect(tx.auditLog.findMany).not.toHaveBeenCalled();
});

it.each(['DRAFT', 'REJECTED'])('submits %s and records the actor in one transaction', async status => {
  const { tx } = fixture(status);
  await submit().expect(200);
  expect(prisma.$transaction).toHaveBeenCalledOnce();
  expect(tx.property.updateMany.mock.calls[0][0]).toMatchObject({
    where: { id, ownerId, status, archivedAt: null }, data: { status: 'PENDING_APPROVAL', isVerified: false },
  });
  expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({
    actorId: ownerId, entityId: id, action: 'LISTING_APPROVAL', metadata: { ownerId, status: 'PENDING_APPROVAL' },
  });
});

it.each(['PENDING_APPROVAL', 'APPROVED', 'PUBLISHED', 'ARCHIVED', 'SOLD', 'RENTED'])('rejects %s submission', async status => {
  const { tx } = fixture(status);
  await submit().expect(409);
  expect(tx.property.updateMany).not.toHaveBeenCalled();
});

it('rejects missing images and invalid details even on the legacy status route', async () => {
  const { tx, item } = fixture();
  item.price = '0';
  item.images = [];
  const result = await submit().expect(400);
  expect(result.body.errors.map((error: { field: string }) => error.field)).toEqual(['price', 'images']);
  vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({ ownerId } as never);
  await request(app).patch(statusPath).set('Authorization', token).send({ status: 'PENDING_APPROVAL' }).expect(400);
  expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it('does not log a second submission after a concurrent change', async () => {
  const { tx } = fixture();
  tx.property.updateMany.mockResolvedValue({ count: 0 });
  await submit().expect(409);
  expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it('prevents self-review and requires a reason to reject', async () => {
  const { tx } = fixture('PENDING_APPROVAL');
  vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({ ownerId } as never);
  await request(app).patch(statusPath).set('Authorization', token).send({ status: 'APPROVED' }).expect(403);
  await decide('APPROVED', undefined, ownerId).expect(403);
  await decide('REJECTED').expect(400);
  expect(tx.property.updateMany).not.toHaveBeenCalled();
});

it.each(['APPROVED', 'REJECTED'])('records an administrator decision of %s', async status => {
  const { tx } = fixture('PENDING_APPROVAL');
  await decide(status, 'Fix address').expect(200);
  expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({
    actorId: admin, metadata: { ownerId, status, reason: status === 'REJECTED' ? 'Fix address' : null },
  });
});

it('returns the rejection reason, submission time and only this owner’s timeline', async () => {
  const { tx } = fixture('REJECTED');
  const createdAt = new Date();
  tx.auditLog.findMany.mockResolvedValue([
    { id: '2', createdAt, metadata: { ownerId, status: 'REJECTED', reason: 'Fix address' } },
    { id: '1', createdAt, metadata: { ownerId, status: 'PENDING_APPROVAL', reason: null } },
    { id: '0', createdAt, metadata: { ownerId: admin, status: 'APPROVED', reason: null } },
  ]);
  expect((await read('status').expect(200)).body.data).toMatchObject({
    status: 'REJECTED', rejectionReason: 'Fix address', submittedAt: createdAt.toISOString(),
  });
  expect((await read('history').expect(200)).body.data).toHaveLength(2);
  expect(tx.auditLog.findMany.mock.calls[0][0].orderBy).toEqual({ createdAt: 'desc' });
});
