import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const id = randomUUID();
const owner = randomUUID();
const buyerId = randomUUID();
const token = (role: 'SELLER' | 'BUYER') => 'Bearer ' + signAuthToken({ sub: owner, role, email: 'seller@example.com' });
const auth = token('SELLER');
const offers = '/api/seller/offers';
const visits = '/api/seller/visits';
const respond = (action: string) => request(app).patch(offers + '/' + id + '/respond').set('Authorization', auth).send({ action });
const counter = (body: object) => request(app).post(offers + '/' + id + '/counter').set('Authorization', auth).send(body);
const visit = (action: string) => request(app).patch(visits + '/' + id + '/respond').set('Authorization', auth).send({ action });

function fixture(status: string | null) {
  const item = {
    id, status, sellerId: owner, hostId: owner, buyerId, propertyId: randomUUID(),
    property: { title: 'Garden Villa' }, seller: { email: 'Seller' }, host: { email: 'Host' }, buyer: { email: 'Buyer' },
    offerAmount: 950000, askingPrice: 1000000, timeline: [], updatedAt: new Date(),
    scheduledDate: new Date('2099-04-05'), timeSlot: '09:30 AM', notes: 'Original notes',
    ...(status === 'RESCHEDULED' ? { requestedDate: new Date('2099-04-10'), requestedSlot: '04:00 PM',
      originalStatus: 'CONFIRMED', requestedNotes: 'New notes' } : {}),
  };
  const model = () => ({
    findFirst: vi.fn().mockResolvedValueOnce(status ? item : null).mockResolvedValue(null),
    update: vi.fn().mockImplementation(({ data }) => ({ ...item, ...data, timeline: [] })),
  });
  const tx = { purchaseOffer: model(), propertyVisit: model(), notification: { create: vi.fn() }, auditLog: { create: vi.fn() } };
  vi.spyOn(prisma, '$transaction').mockImplementation(async callback => callback(tx as never));
  return tx;
}

afterEach(() => { vi.restoreAllMocks(); });

it('requires seller authentication on all routes', async () => {
  for (const make of [() => request(app).get(offers), () => request(app).get(visits),
    () => request(app).patch(offers + '/' + id + '/respond'), () => request(app).post(offers + '/' + id + '/counter'),
    () => request(app).patch(visits + '/' + id + '/respond')]) {
    await make().expect(401);
    await make().set('Authorization', token('BUYER')).expect(403);
  }
});

it('restricts both inboxes to the active seller and their properties', async () => {
  const o = vi.spyOn(prisma.purchaseOffer, 'findMany').mockResolvedValue([]);
  const v = vi.spyOn(prisma.propertyVisit, 'findMany').mockResolvedValue([]);
  await request(app).get(offers).set('Authorization', auth).expect(200);
  await request(app).get(visits).set('Authorization', auth).expect(200);
  expect(o.mock.calls[0][0]?.where).toMatchObject({ sellerId: owner, property: { ownerId: owner }, seller: { status: 'ACTIVE' } });
  expect(v.mock.calls[0][0]?.where).toMatchObject({ hostId: owner, property: { ownerId: owner }, host: { status: 'ACTIVE' } });
});

it('does not modify foreign offers or visits', async () => {
  const tx = fixture(null);
  await respond('ACCEPT').expect(404);
  await visit('CONFIRM').expect(404);
  expect(tx.purchaseOffer.findFirst.mock.calls[0][0].where).toMatchObject({ id, sellerId: owner, property: { ownerId: owner } });
  expect(tx.propertyVisit.findFirst.mock.calls[0][0].where).toMatchObject({ id, hostId: owner, property: { ownerId: owner } });
  expect(tx.notification.create).not.toHaveBeenCalled();
});

it.each([0, -1, 1.234, 1e13, '1000'])('rejects invalid counter amount %s', async counterAmount => {
  await counter({ counterAmount, message: 'Alternative price' }).expect(400);
});

it('validates counter messages and prevents actor overrides', async () => {
  await counter({ counterAmount: 1000, message: ' ' }).expect(400);
  await counter({ counterAmount: 1000, message: 'Hi', sellerId: owner }).expect(400);
  await visit('RESCHEDULED').expect(400);
  await respond('COUNTER').expect(400);
});

it('records a counteroffer and its message in the shared timeline', async () => {
  const tx = fixture('SUBMITTED');
  await counter({ counterAmount: 975000, message: ' Includes parking ' }).expect(200);
  expect(tx.purchaseOffer.update.mock.calls[0][0]).toMatchObject({
    where: { id, status: 'SUBMITTED', sellerId: owner },
    data: { status: 'COUNTERED', counterAmount: 975000, timeline: { create: {
      actorId: owner, amount: 975000, note: 'Includes parking',
    } } },
  });
  expect(tx.notification.create.mock.calls[0][0].data.userId).toBe(buyerId);
});

it.each(['ACCEPT', 'REJECT'])('allows %s for a revised offer', async action => {
  fixture('UNDER_REVIEW');
  expect((await respond(action).expect(200)).body.data.status).toBe(action + 'ED');
});

it.each(['ACCEPTED', 'REJECTED', 'WITHDRAWN', 'COUNTERED'])('locks %s offers', async status => {
  const tx = fixture(status);
  await respond('ACCEPT').expect(409);
  expect(tx.purchaseOffer.update).not.toHaveBeenCalled();
});

it('checks buyer, host and property including held slots before confirming', async () => {
  const tx = fixture('REQUESTED');
  tx.propertyVisit.findFirst.mockResolvedValue({ id: randomUUID() });
  await visit('CONFIRM').expect(409);
  expect(tx.propertyVisit.findFirst.mock.calls[1][0].where.AND).toMatchObject([
    { OR: [{ hostId: owner }, { buyerId }, { propertyId: expect.any(String) }] },
    { OR: [{ status: 'CONFIRMED' }, { status: 'RESCHEDULED', originalStatus: 'CONFIRMED' }] },
  ]);
  expect(tx.propertyVisit.update).not.toHaveBeenCalled();
});

it.each(['CONFIRM', 'REJECT'])('processes %s on a new request', async action => {
  fixture('REQUESTED');
  const result = await visit(action).expect(200);
  expect(result.body.data.status).toBe(action === 'CONFIRM' ? 'CONFIRMED' : 'CANCELLED');
});

it.each(['CONFIRM', 'REJECT'])('processes %s on a reschedule while preserving the correct notes and slot', async action => {
  fixture('RESCHEDULED');
  const result = await visit(action).expect(200);
  expect(result.body.data).toMatchObject(action === 'CONFIRM'
    ? { scheduledDate: '2099-04-10', timeSlot: '04:00 PM', notes: 'New notes', status: 'CONFIRMED', sellerDecision: 'RESCHEDULE_APPROVED' }
    : { scheduledDate: '2099-04-05', timeSlot: '09:30 AM', notes: 'Original notes', status: 'CONFIRMED', sellerDecision: 'RESCHEDULE_REJECTED' });
});

it('prevents changing a cancelled visit', async () => {
  fixture('CANCELLED');
  await visit('CONFIRM').expect(409);
});
