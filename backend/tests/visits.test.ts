import { VisitStatus, VisitType } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const OTHER_BUYER_ID = '00000000-0000-0000-0000-000000000099';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const AGENT_ID = '00000000-0000-0000-0000-000000000003';
const PROPERTY_ID = '00000000-0000-0000-0000-000000000101';
const VISIT_ID = '00000000-0000-0000-0000-000000000301';

const FUTURE_DATE = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
const FUTURE_DATE_2 = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);

describe('PR 008 – Buyer Property Visit Scheduling API (/api/buyer/visits)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-buyer roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/buyer/visits')).status).toBe(401);
    expect((await request(app).post('/api/buyer/visits').send({})).status).toBe(401);
    expect((await request(app).patch(`/api/buyer/visits/${VISIT_ID}/reschedule`).send({})).status).toBe(401);
    expect((await request(app).patch(`/api/buyer/visits/${VISIT_ID}/cancel`).send({})).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/buyer/visits')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('rejects past-date bookings and invalid slots (400), and prevents overlapping slots (409)', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);

    const pastDateRes = await request(app)
      .post('/api/buyer/visits')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        propertyId: PROPERTY_ID,
        scheduledDate: '2020-01-15',
        timeSlot: '11:00 AM',
        visitType: 'IN_PERSON',
      });
    expect(pastDateRes.status).toBe(400);
    expect(pastDateRes.body.message).toMatch(/past/i);

    const badSlotRes = await request(app)
      .post('/api/buyer/visits')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        propertyId: PROPERTY_ID,
        scheduledDate: FUTURE_DATE,
        timeSlot: '03:17 AM',
        visitType: 'IN_PERSON',
      });
    expect(badSlotRes.status).toBe(400);

    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: PROPERTY_ID,
      title: 'Emerald Sky Residence',
      ownerId: SELLER_ID,
      agentId: AGENT_ID,
    } as never);
    vi.spyOn(prisma.propertyVisit, 'findFirst').mockResolvedValueOnce({ id: 'existing-visit' } as never);

    const overlapRes = await request(app)
      .post('/api/buyer/visits')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        propertyId: PROPERTY_ID,
        scheduledDate: FUTURE_DATE,
        timeSlot: '11:00 AM',
        visitType: 'IN_PERSON',
      });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.message).toMatch(/overlaps/i);
  });

  it('creates a visit request in REQUESTED status requiring seller/agent confirmation (201)', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: PROPERTY_ID,
      title: 'Emerald Sky Residence',
      ownerId: SELLER_ID,
      agentId: AGENT_ID,
    } as never);
    vi.spyOn(prisma.propertyVisit, 'findFirst').mockResolvedValueOnce(null);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        propertyVisit: {
          create: vi.fn().mockResolvedValue({
            id: VISIT_ID,
            propertyId: PROPERTY_ID,
            buyerId: BUYER_ID,
            hostId: AGENT_ID,
            scheduledDate: new Date(`${FUTURE_DATE}T00:00:00.000Z`),
            timeSlot: '11:00 AM',
            visitType: VisitType.IN_PERSON,
            status: VisitStatus.REQUESTED,
            notes: 'Clubhouse walkthrough',
            createdAt: new Date('2026-12-30T10:00:00Z'),
            updatedAt: new Date('2026-12-30T10:00:00Z'),
            property: {
              id: PROPERTY_ID,
              title: 'Emerald Sky Residence',
              location: { city: 'Vijayawada', locality: 'Benz Circle' },
            },
            buyer: {
              id: BUYER_ID,
              email: 'buyer@estatehub.demo',
              profile: { fullName: 'Aarav Reddy' },
            },
            host: {
              id: AGENT_ID,
              email: 'agent@estatehub.demo',
              role: 'AGENT',
              profile: { fullName: 'Vikram Agent' },
            },
          }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-1' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) },
      };
      return callback(txMock);
    }) as never);

    const res = await request(app)
      .post('/api/buyer/visits')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        propertyId: PROPERTY_ID,
        scheduledDate: FUTURE_DATE,
        timeSlot: '11:00 AM',
        visitType: 'IN_PERSON',
        notes: 'Clubhouse walkthrough',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('REQUESTED');
    expect(res.body.data.requiresConfirmation).toBe(true);
    expect(res.body.data.hostRole).toBe('AGENT');
  });

  it('lists buyer visits, enforces ownership, reschedules, and cancels eligible visits', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.propertyVisit, 'findMany').mockResolvedValueOnce([]);

    const listRes = await request(app)
      .get('/api/buyer/visits')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toEqual({ items: [], count: 0 });

    // Forbidden when visit belongs to another buyer
    vi.spyOn(prisma.propertyVisit, 'findUnique').mockResolvedValueOnce({
      buyerId: OTHER_BUYER_ID,
    } as never);

    const forbiddenReschedule = await request(app)
      .patch(`/api/buyer/visits/${VISIT_ID}/reschedule`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ scheduledDate: FUTURE_DATE_2, timeSlot: '04:00 PM' });
    expect(forbiddenReschedule.status).toBe(403);

    // Valid reschedule
    vi.spyOn(prisma.propertyVisit, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce({
        id: VISIT_ID,
        propertyId: PROPERTY_ID,
        buyerId: BUYER_ID,
        hostId: SELLER_ID,
        status: VisitStatus.CONFIRMED,
        notes: null,
        property: { title: 'Emerald Sky Residence' },
      } as never);
    vi.spyOn(prisma.propertyVisit, 'findFirst').mockResolvedValueOnce(null);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        propertyVisit: {
          update: vi.fn().mockResolvedValue({
            id: VISIT_ID,
            propertyId: PROPERTY_ID,
            buyerId: BUYER_ID,
            hostId: SELLER_ID,
            scheduledDate: new Date(`${FUTURE_DATE_2}T00:00:00.000Z`),
            timeSlot: '04:00 PM',
            visitType: VisitType.IN_PERSON,
            status: VisitStatus.RESCHEDULED,
            notes: null,
            createdAt: new Date('2026-12-30T10:00:00Z'),
            updatedAt: new Date('2026-12-30T10:15:00Z'),
            property: {
              id: PROPERTY_ID,
              title: 'Emerald Sky Residence',
              location: { city: 'Vijayawada', locality: 'Benz Circle' },
            },
            buyer: {
              id: BUYER_ID,
              email: 'buyer@estatehub.demo',
              profile: { fullName: 'Aarav Reddy' },
            },
            host: {
              id: SELLER_ID,
              email: 'seller@estatehub.demo',
              role: 'SELLER',
              profile: { fullName: 'Kiran Seller' },
            },
          }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-2' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-2' }) },
      };
      return callback(txMock);
    }) as never);

    const rescheduleRes = await request(app)
      .patch(`/api/buyer/visits/${VISIT_ID}/reschedule`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ scheduledDate: FUTURE_DATE_2, timeSlot: '04:00 PM' });

    expect(rescheduleRes.status).toBe(200);
    expect(rescheduleRes.body.data.status).toBe('RESCHEDULED');
    expect(rescheduleRes.body.data.requiresConfirmation).toBe(true);

    // Reject cancelling a COMPLETED visit
    vi.spyOn(prisma.propertyVisit, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce({
        id: VISIT_ID,
        buyerId: BUYER_ID,
        hostId: SELLER_ID,
        status: VisitStatus.COMPLETED,
        notes: null,
        property: { title: 'Emerald Sky Residence' },
      } as never);

    const cancelCompleted = await request(app)
      .patch(`/api/buyer/visits/${VISIT_ID}/cancel`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({});
    expect(cancelCompleted.status).toBe(400);
  });
});
