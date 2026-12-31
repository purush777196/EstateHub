import { PropertyStatus } from '@prisma/client';
import sharp from 'sharp';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  ADVERTISEMENT_ACTIVE_ACTION,
  ADVERTISEMENT_ENTITY_TYPE,
  ADVERTISEMENT_REMOVED_ACTION,
} from '../src/modules/marketing/advertisement.service.js';
import { signAuthToken } from '../src/utils/security.js';

const MANAGER_ID = '00000000-0000-0000-0000-000000000041';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const PROP_PUBLISHED_ID = '00000000-0000-0000-0000-000000006001';
const PROP_DRAFT_ID = '00000000-0000-0000-0000-000000006002';
const AD_ACTIVE_ID = '00000000-0000-0000-0000-000000007001';
const AD_SCHED_ID = '00000000-0000-0000-0000-000000007002';
const AD_EXPIRED_ID = '00000000-0000-0000-0000-000000007003';
const APPROVED_MEDIA_URL = 'http://localhost:5000/uploads/properties/approved-villa.webp';

function isoOffsetDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function createSamplePngBase64(): Promise<string> {
  const pngBuffer = await sharp({
    create: {
      width: 16,
      height: 16,
      channels: 3,
      background: { r: 5, g: 150, b: 105 },
    },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${pngBuffer.toString('base64')}`;
}

function buildMockProperty(
  id: string,
  status: PropertyStatus = PropertyStatus.PUBLISHED,
) {
  return {
    id,
    title: id === PROP_PUBLISHED_ID ? 'Jubilee Hero Villa' : 'Draft Hidden Listing',
    slug: 'jubilee-hero-villa',
    price: 25000000,
    status,
    archivedAt: null,
    location: { city: 'Hyderabad', locality: 'Jubilee Hills' },
    images: [{ url: APPROVED_MEDIA_URL, isCover: true }],
  };
}

function buildAdLog(
  id: string,
  overrides: Partial<{
    title: string;
    propertyId: string;
    placement: 'HOME_HERO' | 'SEARCH_SIDEBAR' | 'LISTING_SPOTLIGHT' | 'CATEGORY_TOP';
    startDate: string;
    endDate: string;
    isActive: boolean;
  }> = {},
) {
  return {
    id,
    actorId: MANAGER_ID,
    actorRole: 'MARKETING_MANAGER',
    action: ADVERTISEMENT_ACTIVE_ACTION,
    entityType: ADVERTISEMENT_ENTITY_TYPE,
    entityId: overrides.propertyId ?? PROP_PUBLISHED_ID,
    requestId: null,
    ipAddress: null,
    metadata: {
      title: overrides.title ?? 'Hyderabad Luxury Hero Banner',
      description: 'Showcase banner featuring verified Jubilee Hills villa.',
      propertyId: overrides.propertyId ?? PROP_PUBLISHED_ID,
      placement: overrides.placement ?? 'HOME_HERO',
      bannerImageUrl: APPROVED_MEDIA_URL,
      bannerFileName: 'approved-villa.webp',
      bannerMimeType: 'image/webp',
      bannerSizeBytes: 1200,
      startDate: overrides.startDate ?? isoOffsetDays(-1),
      endDate: overrides.endDate ?? isoOffsetDays(15),
      isActive: overrides.isActive ?? true,
    },
    createdAt: new Date('2026-12-30T10:00:00.000Z'),
    actor: {
      email: 'marketing@estatehub.demo',
      profile: { fullName: 'Neha Marketing' },
    },
  };
}

describe('PR 096 – Advertisement and Banner Management API (/api/marketing/advertisements)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role checks (403), and Zod date validation (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/marketing/advertisements')).status).toBe(401);
    expect((await request(app).post('/api/marketing/advertisements').send({})).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    expect(
      (
        await request(app)
          .get('/api/marketing/advertisements')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const badDateRes = await request(app)
      .post('/api/marketing/advertisements')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Invalid Date Ad',
        description: 'End date before start date check.',
        propertyId: PROP_PUBLISHED_ID,
        placement: 'HOME_HERO',
        startDate: isoOffsetDays(10),
        endDate: isoOffsetDays(2),
        approvedMediaUrl: APPROVED_MEDIA_URL,
      });

    expect(badDateRes.status).toBe(400);
  });

  it('rejects non-published properties (400), unapproved media URLs (400), and corrupt image payloads (400)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    // Non-published property rejected
    vi.spyOn(prisma.property, 'findUnique').mockResolvedValueOnce(
      buildMockProperty(PROP_DRAFT_ID, PropertyStatus.DRAFT) as never,
    );

    const draftRes = await request(app)
      .post('/api/marketing/advertisements')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Draft Ad Blocked',
        description: 'Attempting to advertise an unpublished property.',
        propertyId: PROP_DRAFT_ID,
        placement: 'SEARCH_SIDEBAR',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(10),
        approvedMediaUrl: APPROVED_MEDIA_URL,
      });
    expect(draftRes.status).toBe(400);

    // Unapproved external media URL rejected
    vi.spyOn(prisma.property, 'findUnique').mockResolvedValue(
      buildMockProperty(PROP_PUBLISHED_ID, PropertyStatus.PUBLISHED) as never,
    );

    const untrustedUrlRes = await request(app)
      .post('/api/marketing/advertisements')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'External Unapproved Banner',
        description: 'Attempting to reference unapproved external image host.',
        propertyId: PROP_PUBLISHED_ID,
        placement: 'HOME_HERO',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(10),
        approvedMediaUrl: 'https://untrusted.example.com/banner.png',
      });
    expect(untrustedUrlRes.status).toBe(400);

    // Corrupt image bytes with image/png header rejected by sharp validation
    const corruptBase64 = `data:image/png;base64,${Buffer.from('not-a-real-png').toString('base64')}`;
    const corruptRes = await request(app)
      .post('/api/marketing/advertisements')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Spoofed Banner File',
        description: 'Spoofed PNG content must fail image decoding validation.',
        propertyId: PROP_PUBLISHED_ID,
        placement: 'HOME_HERO',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(10),
        bannerImageBase64: corruptBase64,
      });
    expect(corruptRes.status).toBe(400);
  });

  it('excludes expired advertisements by default and strictly excludes non-active ones from /public', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      buildAdLog(AD_ACTIVE_ID, {
        title: 'Active Home Hero Ad',
        startDate: isoOffsetDays(-1),
        endDate: isoOffsetDays(10),
      }),
      buildAdLog(AD_SCHED_ID, {
        title: 'Scheduled Sidebar Ad',
        placement: 'SEARCH_SIDEBAR',
        startDate: isoOffsetDays(4),
        endDate: isoOffsetDays(15),
      }),
      buildAdLog(AD_EXPIRED_ID, {
        title: 'Expired Holiday Ad',
        startDate: isoOffsetDays(-20),
        endDate: isoOffsetDays(-4),
      }),
    ] as never);

    vi.spyOn(prisma.property, 'findMany').mockResolvedValue([
      buildMockProperty(PROP_PUBLISHED_ID),
    ] as never);

    const managerRes = await request(app)
      .get('/api/marketing/advertisements')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(managerRes.status).toBe(200);
    expect(managerRes.body.data.items).toHaveLength(2);
    expect(managerRes.body.data.items.map((i: { status: string }) => i.status)).toEqual([
      'ACTIVE',
      'SCHEDULED',
    ]);

    const publicRes = await request(app).get('/api/marketing/advertisements/public');
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data.items).toHaveLength(1);
    expect(publicRes.body.data.items[0].title).toBe('Active Home Hero Ad');
  });

  it('creates with validated PNG upload, edits/deactivates, and deletes an advertisement', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const samplePng = await createSamplePngBase64();

    vi.spyOn(prisma.property, 'findUnique').mockResolvedValue(
      buildMockProperty(PROP_PUBLISHED_ID) as never,
    );
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue(
      buildAdLog(AD_ACTIVE_ID, { title: 'Verified Hero Banner' }) as never,
    );

    const createRes = await request(app)
      .post('/api/marketing/advertisements')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Verified Hero Banner',
        description: 'High-impact hero banner targeting villa buyers in Hyderabad.',
        propertyId: PROP_PUBLISHED_ID,
        placement: 'HOME_HERO',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(20),
        bannerImageBase64: samplePng,
        bannerFileName: 'hero-villa.png',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toMatchObject({
      title: 'Verified Hero Banner',
      placement: 'HOME_HERO',
      status: 'ACTIVE',
    });

    vi.spyOn(prisma.auditLog, 'findUnique').mockResolvedValue(
      buildAdLog(AD_ACTIVE_ID, { title: 'Verified Hero Banner' }) as never,
    );
    vi.spyOn(prisma.auditLog, 'update').mockResolvedValueOnce(
      buildAdLog(AD_ACTIVE_ID, {
        title: 'Updated Sidebar Banner',
        placement: 'SEARCH_SIDEBAR',
        isActive: false,
      }) as never,
    );

    const patchRes = await request(app)
      .patch(`/api/marketing/advertisements/${AD_ACTIVE_ID}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Updated Sidebar Banner',
        placement: 'SEARCH_SIDEBAR',
        isActive: false,
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data).toMatchObject({
      title: 'Updated Sidebar Banner',
      placement: 'SEARCH_SIDEBAR',
      isActive: false,
      status: 'INACTIVE',
    });

    const deleteUpdateMock = vi.fn().mockResolvedValue({});
    vi.spyOn(prisma.auditLog, 'update').mockImplementationOnce(deleteUpdateMock as never);

    const deleteRes = await request(app)
      .delete(`/api/marketing/advertisements/${AD_ACTIVE_ID}`)
      .set('Authorization', `Bearer ${managerToken}`);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data).toEqual({ id: AD_ACTIVE_ID, removed: true });
    expect(deleteUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: AD_ACTIVE_ID },
        data: expect.objectContaining({ action: ADVERTISEMENT_REMOVED_ACTION }),
      }),
    );
  });
});
