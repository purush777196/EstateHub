import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const id = randomUUID();
const buyerId = randomUUID();
const sellerId = randomUUID();
const path = '/api/seller/enquiries';
const detail = path + '/' + id;
const auth = (role: 'SELLER' | 'BUYER') => 'Bearer ' + signAuthToken({
  sub: role === 'SELLER' ? sellerId : buyerId, email: 'user@example.com', role,
});
const token = auth('SELLER');
const reply = (body: object) => request(app).post(detail + '/reply').set('Authorization', token).send(body);
const close = () => request(app).patch(detail + '/close').set('Authorization', token);
const scope = { recipientId: sellerId, recipient: { role: 'SELLER', status: 'ACTIVE' }, property: { ownerId: sellerId } };
const seller = { id: sellerId, role: 'SELLER', email: 'seller@example.com', profile: { fullName: 'Seller' } };
const record = {
  id, buyerId, recipientId: sellerId, buyer: { email: 'buyer@example.com' }, recipient: seller,
  property: { id: randomUUID(), title: 'Park View' }, subject: 'Visit', message: 'When can I visit?',
  status: 'RESPONDED', responses: [
    { id: randomUUID(), sender: seller, senderId: sellerId, message: 'Tomorrow', createdAt: new Date() },
  ],
};

function fixture(count: number, existing: object | null = record) {
  const tx = {
    propertyEnquiry: { updateMany: vi.fn().mockResolvedValue({ count }), findFirst: vi.fn().mockResolvedValue(existing) },
    enquiryResponse: { create: vi.fn() }, notification: { create: vi.fn() }, auditLog: { create: vi.fn() },
  };
  vi.spyOn(prisma, '$transaction').mockImplementation(async callback => callback(tx as never));
  return tx;
}

afterEach(() => { vi.restoreAllMocks(); });

it('requires a seller session for every endpoint', async () => {
  for (const call of [() => request(app).get(path), () => request(app).get(detail),
    () => request(app).post(detail + '/reply'), () => request(app).patch(detail + '/close')]) {
    await call().expect(401);
    await call().set('Authorization', auth('BUYER')).expect(403);
  }
});

it('filters owned records but counts all unanswered enquiries', async () => {
  const list = vi.spyOn(prisma.propertyEnquiry, 'findMany').mockResolvedValue([record] as never);
  const count = vi.spyOn(prisma.propertyEnquiry, 'count').mockResolvedValue(2);
  const res = await request(app).get(path + '?q=Park&status=RESPONDED').set('Authorization', token).expect(200);
  expect(list.mock.calls[0][0]?.where).toMatchObject({ ...scope, status: 'RESPONDED',
    OR: expect.arrayContaining([{ property: { title: { contains: 'Park', mode: 'insensitive' } } }]) });
  expect(count.mock.calls[0][0]?.where).toMatchObject({ ...scope, status: 'PENDING' });
  expect(res.body.data).toMatchObject({ count: 1, unansweredCount: 2 });
});

it('does not expose foreign enquiries for read, reply or closure', async () => {
  const get = vi.spyOn(prisma.propertyEnquiry, 'findFirst').mockResolvedValue(null);
  await request(app).get(detail).set('Authorization', token).expect(404);
  expect(get.mock.calls[0][0]?.where).toMatchObject({ id, ...scope });
  const tx = fixture(0, null);
  await reply({ message: 'Hello' }).expect(404);
  await close().expect(404);
  for (const [args] of tx.propertyEnquiry.updateMany.mock.calls) expect(args.where).toMatchObject(scope);
  expect(tx.enquiryResponse.create).not.toHaveBeenCalled();
});

it.each([{}, { message: '   ' }, { message: 'x'.repeat(2001) }, { message: 'Hi', senderId: buyerId }])(
  'rejects invalid replies before writing', async body => {
    fixture(1);
    await reply(body).expect(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

it('writes the seller response, buyer notification and status together', async () => {
  const tx = fixture(1);
  const res = await reply({ message: ' Tomorrow ' }).expect(201);
  expect(tx.propertyEnquiry.updateMany.mock.calls[0][0]).toMatchObject({
    where: { id, ...scope, status: { not: 'CLOSED' } }, data: { status: 'RESPONDED' },
  });
  expect(tx.enquiryResponse.create).toHaveBeenCalledWith({ data: { enquiryId: id, senderId: sellerId, message: 'Tomorrow' } });
  expect(tx.notification.create.mock.calls[0][0].data.userId).toBe(buyerId);
  expect(tx.auditLog.create).toHaveBeenCalledOnce();
  expect(res.body.data.responses[0]).toMatchObject({ senderId: sellerId, message: 'Tomorrow', senderRole: 'SELLER' });
});

it('closes without deleting or creating replies', async () => {
  const tx = fixture(1, { ...record, status: 'CLOSED' });
  const res = await close().expect(200);
  expect(tx.propertyEnquiry.updateMany.mock.calls[0][0].data).toEqual({ status: 'CLOSED' });
  expect(tx.enquiryResponse.create).not.toHaveBeenCalled();
  expect(res.body.data.responses).toHaveLength(1);
});

it('blocks late replies and repeated closure', async () => {
  const tx = fixture(0, { id });
  await reply({ message: 'Too late' }).expect(409);
  await close().expect(409);
  expect(tx.enquiryResponse.create).not.toHaveBeenCalled();
  expect(tx.notification.create).not.toHaveBeenCalled();
});
