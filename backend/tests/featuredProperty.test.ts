import { Prisma, PropertyCategory, PropertyListingType, PropertyStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  FEATURED_ACTIVE_ACTION,
  FEATURED_ENTITY_TYPE,
  FEATURED_REMOVED_ACTION,
} from '../src/modules/marketing/featuredProperty.service.js';
import { signAuthToken } from '../src/utils/security.js';

const MANAGER_ID = '00000000-0000-0000-0000-000000000041';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const PROP_PUBLISHED_ID = '00000000-0000-0000-0000-000000002001';
const PROP_DRAFT_ID = '00000000-0000-0000-0000-000000002002';
const SLOT_ACTIVE_ID = '00000000-0000-0000-0000-000000003001';
const SLOT_SCHEDULED_ID = '00000000-0000-0000-0000-000000003002';
const SLOT_EXPIRED_ID = '00000000-0000-0000-0000-000000003003';

function isoOffsetDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function buildMockProperty(
  id: string,
  status: PropertyStatus = PropertyStatus.PUBLISHED,
  archivedAt: Date | null = null,
) {
  return {
    id,
    title: id === PROP_PUBLISHED_ID ? 'Jubilee Sky Villa' : 'Unpublished Draft Flat',
    slug: id === PROP_PUBLISHED_ID ? 'jubilee-sky-villa' : 'draft-flat',
    category: PropertyCategory.VILLA,
    listingType: PropertyListingType.SALE,
    status,
    price: new Prisma.Decimal(24500000),
    isFeatured: status === PropertyStatus.PUBLISHED,
    archivedAt,
    location: {
      city: 'Hyderabad',
      locality: 'Jubilee Hills',
      state: 'Telangana',
    },
    images: [{ url: 'https://example.com/villa.jpg', isCover: true }],
  };
}

function buildSlotLog(
  id: string,
  propertyId: string,
  startDate: string,
  endDate: string,
  priority: number,
) {
  return {
    id,
    actorId: MANAGER_ID,
    actorRole: 'MARKETING_MANAGER',
    action: FEATURED_ACTIVE_ACTION,
    entityType: FEATURED_ENTITY_TYPE,
    entityId: propertyId,
    requestId: null,
    ipAddress: null,
    metadata: { propertyId, startDate, endDate, priority },
    createdAt: new Date('2026-12-30T10:00:00.000Z'),
    actor: {
      email: 'marketing@estatehub.demo',
      profile: { fullName: 'Neha Marketing' },
    },
  };
}

describe('PR 094 – Featured Property Management API (/api/marketing/featured-properties)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role authorization (403), and Zod validation (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/marketing/featured-properties')).status).toBe(401);
    expect((await request(app).post('/api/marketing/featured-properties').send({})).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });
    expect(
      (
        await request(app)
          .get('/api/marketing/featured-properties')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const badDateRes = await request(app)
      .post('/api/marketing/featured-properties')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        propertyId: PROP_PUBLISHED_ID,
        startDate: isoOffsetDays(10),
        endDate: isoOffsetDays(2),
        priority: 1,
      });

    expect(badDateRes.status).toBe(400);
  });

  it('lists active and scheduled featured properties and excludes expired listings by default', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const activeStart = isoOffsetDays(-1);
    const activeEnd = isoOffsetDays(15);
    const schedStart = isoOffsetDays(5);
    const schedEnd = isoOffsetDays(20);
    const expStart = isoOffsetDays(-20);
    const expEnd = isoOffsetDays(-5);

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      buildSlotLog(SLOT_EXPIRED_ID, PROP_PUBLISHED_ID, expStart, expEnd, 3),
      buildSlotLog(SLOT_SCHEDULED_ID, PROP_PUBLISHED_ID, schedStart, schedEnd, 2),
      buildSlotLog(SLOT_ACTIVE_ID, PROP_PUBLISHED_ID, activeStart, activeEnd, 1),
    ] as never);

    vi.spyOn(prisma.property, 'findMany').mockResolvedValue([
      buildMockProperty(PROP_PUBLISHED_ID, PropertyStatus.PUBLISHED),
    ] as never);

    const defaultRes = await request(app)
      .get('/api/marketing/featured-properties')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(defaultRes.status).toBe(200);
    expect(defaultRes.body.data.items).toHaveLength(2);
    expect(defaultRes.body.data.items.map((i: { status: string }) => i.status)).toEqual([
      'ACTIVE',
      'SCHEDULED',
    ]);
    expect(defaultRes.body.data.summary).toMatchObject({
      activeCount: 1,
      scheduledCount: 1,
      expiredCount: 1,
    });

    const includeExpiredRes = await request(app)
      .get('/api/marketing/featured-properties?includeExpired=true')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(includeExpiredRes.status).toBe(200);
    expect(includeExpiredRes.body.data.items).toHaveLength(3);
  });

  it('rejects non-published properties (400) and overlapping featured periods (409)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const startDate = isoOffsetDays(0);
    const endDate = isoOffsetDays(14);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        property: {
          findUnique: vi.fn().mockResolvedValue(buildMockProperty(PROP_DRAFT_ID, PropertyStatus.DRAFT)),
          update: vi.fn(),
        },
        auditLog: { findMany: vi.fn().mockResolvedValue([]) },
      })) as never);

    const draftRes = await request(app)
      .post('/api/marketing/featured-properties')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ propertyId: PROP_DRAFT_ID, startDate, endDate, priority: 1 });

    expect(draftRes.status).toBe(400);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        property: {
          findUnique: vi.fn().mockResolvedValue(buildMockProperty(PROP_PUBLISHED_ID)),
          update: vi.fn(),
        },
        auditLog: {
          findMany: vi.fn().mockResolvedValue([
            buildSlotLog(SLOT_ACTIVE_ID, PROP_PUBLISHED_ID, isoOffsetDays(-1), isoOffsetDays(7), 1),
          ]),
        },
      })) as never);

    const overlapRes = await request(app)
      .post('/api/marketing/featured-properties')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ propertyId: PROP_PUBLISHED_ID, startDate, endDate, priority: 2 });

    expect(overlapRes.status).toBe(409);
  });

  it('creates, updates, and removes featured property listings while syncing Property.isFeatured', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const startDate = isoOffsetDays(0);
    const endDate = isoOffsetDays(10);
    const propertyUpdateMock = vi.fn().mockResolvedValue({});

    vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        property: {
          findUnique: vi.fn().mockResolvedValue(buildMockProperty(PROP_PUBLISHED_ID)),
          update: propertyUpdateMock,
        },
        auditLog: {
          findMany: vi
            .fn()
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce([
              buildSlotLog(SLOT_ACTIVE_ID, PROP_PUBLISHED_ID, startDate, endDate, 2),
            ]),
          create: vi
            .fn()
            .mockResolvedValue(
              buildSlotLog(SLOT_ACTIVE_ID, PROP_PUBLISHED_ID, startDate, endDate, 2),
            ),
        },
      })) as never);

    const createRes = await request(app)
      .post('/api/marketing/featured-properties')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ propertyId: PROP_PUBLISHED_ID, startDate, endDate, priority: 2 });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toMatchObject({
      id: SLOT_ACTIVE_ID,
      propertyId: PROP_PUBLISHED_ID,
      priority: 2,
      status: 'ACTIVE',
    });
    expect(propertyUpdateMock).toHaveBeenCalledWith({
      where: { id: PROP_PUBLISHED_ID },
      data: { isFeatured: true },
    });

    vi.spyOn(prisma.auditLog, 'findUnique').mockResolvedValue(
      buildSlotLog(SLOT_ACTIVE_ID, PROP_PUBLISHED_ID, startDate, endDate, 2) as never,
    );

    const futureStart = isoOffsetDays(3);
    const futureEnd = isoOffsetDays(12);
    const patchPropertyUpdate = vi.fn().mockResolvedValue({});

    vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        property: {
          findUnique: vi.fn().mockResolvedValue(buildMockProperty(PROP_PUBLISHED_ID)),
          update: patchPropertyUpdate,
        },
        auditLog: {
          findMany: vi
            .fn()
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce([
              buildSlotLog(SLOT_ACTIVE_ID, PROP_PUBLISHED_ID, futureStart, futureEnd, 1),
            ]),
          update: vi
            .fn()
            .mockResolvedValue(
              buildSlotLog(SLOT_ACTIVE_ID, PROP_PUBLISHED_ID, futureStart, futureEnd, 1),
            ),
        },
      })) as never);

    const patchRes = await request(app)
      .patch(`/api/marketing/featured-properties/${SLOT_ACTIVE_ID}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ startDate: futureStart, endDate: futureEnd, priority: 1 });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data).toMatchObject({
      priority: 1,
      status: 'SCHEDULED',
    });
    expect(patchPropertyUpdate).toHaveBeenCalledWith({
      where: { id: PROP_PUBLISHED_ID },
      data: { isFeatured: false },
    });

    const deleteLogUpdate = vi.fn().mockResolvedValue({});
    const deletePropUpdate = vi.fn().mockResolvedValue({});

    vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        property: {
          findUnique: vi.fn().mockResolvedValue({ id: PROP_PUBLISHED_ID }),
          update: deletePropUpdate,
        },
        auditLog: {
          update: deleteLogUpdate,
          findMany: vi.fn().mockResolvedValue([]),
        },
      })) as never);

    const deleteRes = await request(app)
      .delete(`/api/marketing/featured-properties/${SLOT_ACTIVE_ID}`)
      .set('Authorization', `Bearer ${managerToken}`);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data).toEqual({
      id: SLOT_ACTIVE_ID,
      propertyId: PROP_PUBLISHED_ID,
      removed: true,
    });
    expect(deleteLogUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SLOT_ACTIVE_ID },
        data: expect.objectContaining({ action: FEATURED_REMOVED_ACTION }),
      }),
    );
    expect(deletePropUpdate).toHaveBeenCalledWith({
      where: { id: PROP_PUBLISHED_ID },
      data: { isFeatured: false },
    });
  });
});
