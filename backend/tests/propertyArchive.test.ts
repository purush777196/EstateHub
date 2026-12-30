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
function call(action: string) {
  return action === 'delete' ? request(app).delete(path) : request(app).patch(path + '/' + action);
}

function mockTransaction(status: string | null, count = 1) {
  const item = { id, status, title: 'Home', updatedAt: new Date(), archivedAt: status === 'ARCHIVED' ? new Date() : null };
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id }]),
    property: {
      findFirst: vi.fn().mockResolvedValue(status ? item : null),
      update: vi.fn().mockResolvedValue(item),
      deleteMany: vi.fn().mockResolvedValue({ count }),
    },
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  };
  vi.spyOn(prisma, '$transaction').mockImplementation(async callback => callback(tx as never));
  return tx;
}

afterEach(() => { vi.restoreAllMocks(); });

it.each(['archive', 'restore', 'delete'])('protects %s against unauthorized changes', async action => {
  const tx = mockTransaction(null);
  await call(action).expect(401);
  await call(action).set('Authorization', auth('BUYER')).expect(403);
  await call(action).set('Authorization', auth('SELLER')).send({ ownerId: sub, status: 'PUBLISHED' }).expect(400);
  await call(action).set('Authorization', auth('SELLER')).expect(404);
  expect(tx.property.findFirst.mock.calls[0][0].where).toMatchObject({
    id, ownerId: sub, owner: { role: 'SELLER', status: 'ACTIVE' },
  });
  expect(tx.property.update).not.toHaveBeenCalled();
  expect(tx.property.deleteMany).not.toHaveBeenCalled();
});

it('archives by status and timestamp without deleting related data', async () => {
  const tx = mockTransaction('PUBLISHED');
  await call('archive').set('Authorization', auth('SELLER')).expect(200);
  expect(tx.property.update.mock.calls[0][0].data).toEqual({ status: 'ARCHIVED', archivedAt: expect.any(Date) });
  expect(tx.property.deleteMany).not.toHaveBeenCalled();
  expect(tx.auditLog.create.mock.calls[0][0].data.action).toBe('PROPERTY_ARCHIVED');
});

it('restores only to an unverified draft', async () => {
  const tx = mockTransaction('ARCHIVED');
  await call('restore').set('Authorization', auth('SELLER')).expect(200);
  expect(tx.property.update.mock.calls[0][0].data).toEqual({
    status: 'DRAFT', archivedAt: null, isFeatured: false, isVerified: false,
  });
});

it.each([['archive', 'ARCHIVED'], ['restore', 'DRAFT'], ['delete', 'ARCHIVED'],
  ['delete', 'PUBLISHED'], ['delete', 'PENDING_APPROVAL'], ['delete', 'REJECTED']])(
  'rejects %s on %s', async (action, status) => {
    const tx = mockTransaction(status);
    await call(action).set('Authorization', auth('SELLER')).expect(409);
    expect(tx.property.deleteMany).not.toHaveBeenCalled();
    expect(tx.property.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

it('checks all dependent records in the guarded delete', async () => {
  const tx = mockTransaction('DRAFT', 0);
  await call('delete').set('Authorization', auth('SELLER')).expect(409);
  expect(tx.$queryRaw).toHaveBeenCalledOnce();
  expect(tx.property.deleteMany.mock.calls[0][0].where).toMatchObject({
    id, ownerId: sub, status: 'DRAFT', archivedAt: null, purchases: { none: {} },
    offers: { none: {} }, visits: { none: {} }, enquiries: { none: {} },
    favouritedBy: { none: {} }, viewHistory: { none: {} }, images: { none: {} },
  });
  expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it('deletes an eligible draft and retains a deletion audit entry', async () => {
  const tx = mockTransaction('DRAFT');
  await call('delete').set('Authorization', auth('SELLER')).expect(200);
  expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({ actorId: sub, entityId: id, action: 'DRAFT_DELETED' });
});

it('lists archives only when requested by the seller', async () => {
  const read = vi.spyOn(prisma.property, 'findMany').mockResolvedValue([]);
  await request(app).get('/api/seller/properties?includeArchived=true').set('Authorization', auth('SELLER')).expect(200);
  expect(read.mock.calls[0][0]?.where).toMatchObject({ ownerId: sub, OR: [{ archivedAt: null }, { status: 'ARCHIVED' }] });
});
