import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const id = randomUUID();
const sub = randomUUID();
const path = '/api/seller/properties/' + id;
const auth = (role: 'SELLER' | 'BUYER') => 'Bearer ' + signAuthToken({ sub, role, email: 'seller@example.com' });
const patch = (body: object, suffix = '/price') => request(app).patch(path + suffix).set('Authorization', auth('SELLER')).send(body);
const history = () => request(app).get(path + '/price-history').set('Authorization', auth('SELLER'));

function fixture(status: string | null = 'PUBLISHED') {
  const item = { id, status, price: '10000.00', negotiable: true, updatedAt: new Date(),
    builtUpArea: 900, location: {}, amenities: [] };
  const tx = {
    property: {
      findFirst: vi.fn().mockResolvedValue(status ? item : null),
      update: vi.fn().mockResolvedValue({ ...item, price: '9000.25' }),
    },
    auditLog: { create: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
  };
  vi.spyOn(prisma, '$transaction').mockImplementation(async callback => callback(tx as never));
  return tx;
}
afterEach(() => { vi.restoreAllMocks(); });

it('requires a seller session on both routes', async () => {
  for (const make of [() => request(app).patch(path + '/price'), () => request(app).get(path + '/price-history')]) {
    await make().expect(401);
    await make().set('Authorization', auth('BUYER')).expect(403);
  }
});

it.each([{}, { price: 0 }, { price: -20 }, { price: 0.001 }, { price: 1e13 },
  { price: '120' }, { negotiable: 'false' }, { price: 10, ownerId: sub }, { status: 'APPROVED' }])(
  'rejects invalid input %o', async body => { await patch(body).expect(400); });

it('scopes price changes and history to the active owner', async () => {
  const tx = fixture(null);
  await patch({ price: 9000 }).expect(404);
  await history().expect(404);
  for (const [args] of tx.property.findFirst.mock.calls) {
    expect(args.where).toMatchObject({ id, ownerId: sub, owner: { role: 'SELLER', status: 'ACTIVE' } });
  }
  expect(tx.auditLog.findMany).not.toHaveBeenCalled();
  expect(tx.property.update).not.toHaveBeenCalled();
});

it.each(['/price', ''])('includes price changes from the %s edit route exactly once', async suffix => {
  const tx = fixture(suffix ? 'PUBLISHED' : 'DRAFT');
  const extra = suffix ? { negotiable: false } : { title: 'Updated listing' };
  await patch({ price: 9000.25, ...extra }, suffix).expect(200);
  expect(prisma.$transaction).toHaveBeenCalledOnce();
  expect(tx.property.update.mock.calls[0][0].data).toMatchObject({ price: 9000.25, ...extra });
  expect(tx.auditLog.create).toHaveBeenCalledOnce();
  const { data } = tx.auditLog.create.mock.calls[0][0];
  expect(data).toMatchObject({ actorId: sub, entityId: id, action: 'PROPERTY_UPDATED' });
  const createdAt = new Date();
  tx.auditLog.findMany.mockResolvedValue([{ ...data, id: 'log', createdAt }]);
  const result = await history().expect(200);
  expect(result.body.data).toEqual([{ id: 'log', actorId: sub, createdAt: createdAt.toISOString(),
    oldPrice: 10000, newPrice: 9000.25 }]);
});

it('keeps negotiability updates out of price history', async () => {
  const tx = fixture();
  await patch({ negotiable: false }).expect(200);
  const { data } = tx.auditLog.create.mock.calls[0][0];
  expect(data.metadata.changes).toEqual([{ field: 'negotiable', previous: true, updated: false }]);
  tx.auditLog.findMany.mockResolvedValue([data]);
  expect((await history().expect(200)).body.data).toEqual([]);
});

it('aborts the transaction when logging fails', async () => {
  const tx = fixture();
  tx.auditLog.create.mockRejectedValue(new Error('audit unavailable'));
  await patch({ price: 9500 }).expect(500);
  await expect(vi.mocked(prisma.$transaction).mock.results[0].value).rejects.toThrow('audit unavailable');
});

it('prevents changing a finalized sale', async () => {
  const tx = fixture('SOLD');
  await patch({ price: 1 }).expect(409);
  expect(tx.property.update).not.toHaveBeenCalled();
});
