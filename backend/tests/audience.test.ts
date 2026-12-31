import { PropertyCategory } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  AUDIENCE_ACTIVE_ACTION,
  AUDIENCE_ENTITY_TYPE,
  AUDIENCE_REMOVED_ACTION,
} from '../src/modules/marketing/audience.service.js';
import { signAuthToken } from '../src/utils/security.js';

const MANAGER_ID = '00000000-0000-0000-0000-000000000041';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const SEG_1_ID = '00000000-0000-0000-0000-000000008001';
const SEG_2_ID = '00000000-0000-0000-0000-000000008002';

function buildSegmentLog(
  id: string,
  overrides: Partial<{
    name: string;
    description: string;
    preferredLocations: string[];
    preferredPropertyTypes: PropertyCategory[];
    budgetMin?: number;
    budgetMax?: number;
    interestCategory: 'BUYER' | 'TENANT' | 'BOTH';
  }> = {},
) {
  return {
    id,
    actorId: MANAGER_ID,
    actorRole: 'MARKETING_MANAGER',
    action: AUDIENCE_ACTIVE_ACTION,
    entityType: AUDIENCE_ENTITY_TYPE,
    entityId: overrides.interestCategory ?? 'BUYER',
    requestId: null,
    ipAddress: null,
    metadata: {
      name: overrides.name ?? 'Hyderabad Luxury Villa Buyers',
      description:
        overrides.description ?? 'Consented buyer segment seeking luxury villas.',
      preferredLocations: overrides.preferredLocations ?? ['Hyderabad', 'Bengaluru'],
      preferredPropertyTypes: overrides.preferredPropertyTypes ?? [PropertyCategory.VILLA],
      budgetMin: overrides.budgetMin ?? 15000000,
      budgetMax: overrides.budgetMax ?? 50000000,
      interestCategory: overrides.interestCategory ?? 'BUYER',
      consentedPreferencesOnly: true,
    },
    createdAt: new Date('2026-12-30T10:00:00.000Z'),
    actor: {
      email: 'marketing@estatehub.demo',
      profile: { fullName: 'Neha Marketing' },
    },
  };
}

describe('PR 097 – Audience Segmentation API (/api/marketing/audiences)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role checks (403), budget range checks (400), and blocks protected characteristics (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/marketing/audiences')).status).toBe(401);
    expect((await request(app).post('/api/marketing/audiences').send({})).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    expect(
      (
        await request(app)
          .get('/api/marketing/audiences')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    // Protected attribute must be rejected explicitly
    const protectedRes = await request(app)
      .post('/api/marketing/audiences')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Rejected Attribute Segment',
        description: 'Attempting to filter by protected gender attribute.',
        preferredLocations: ['Hyderabad'],
        preferredPropertyTypes: ['VILLA'],
        interestCategory: 'BUYER',
        gender: 'FEMALE',
      });
    expect(protectedRes.status).toBe(400);
    expect(protectedRes.body.message).toMatch(/protected characteristic/i);

    // Invalid budget range rejected
    const badBudgetRes = await request(app)
      .post('/api/marketing/audiences')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Bad Budget Segment',
        description: 'Minimum budget exceeds maximum budget.',
        preferredLocations: ['Hyderabad'],
        preferredPropertyTypes: ['VILLA'],
        budgetMin: 20000000,
        budgetMax: 5000000,
        interestCategory: 'BUYER',
      });
    expect(badBudgetRes.status).toBe(400);
  });

  it('lists segments with aggregate counts and distribution without exposing PII', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      buildSegmentLog(SEG_1_ID, {
        name: 'Hyderabad Luxury Villa Buyers',
        interestCategory: 'BUYER',
      }),
      buildSegmentLog(SEG_2_ID, {
        name: 'IT Park Rental Seekers',
        preferredLocations: ['Bengaluru', 'Pune'],
        preferredPropertyTypes: [PropertyCategory.APARTMENT],
        budgetMin: 25000,
        budgetMax: 75000,
        interestCategory: 'TENANT',
      }),
    ] as never);

    const findUsersSpy = vi.spyOn(prisma.user, 'findMany');
    const countSpy = vi
      .spyOn(prisma.userProfile, 'count')
      .mockResolvedValueOnce(142)
      .mockResolvedValueOnce(318);

    const res = await request(app)
      .get('/api/marketing/audiences')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.items[0]).toMatchObject({
      id: SEG_1_ID,
      name: 'Hyderabad Luxury Villa Buyers',
      matchingAudienceCount: 142,
      consentedPreferencesOnly: true,
    });
    expect(res.body.data.items[1].matchingAudienceCount).toBe(318);
    expect(res.body.data.totalMatchingAudience).toBe(460);
    expect(findUsersSpy).not.toHaveBeenCalled();
    expect(countSpy).toHaveBeenCalledTimes(2);
  });

  it('creates, updates, and deletes audience segments cleanly', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.userProfile, 'count').mockResolvedValue(96);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue(
      buildSegmentLog(SEG_1_ID, {
        name: 'Amaravati Plot Investors',
        preferredLocations: ['Amaravati', 'Vijayawada'],
        preferredPropertyTypes: [PropertyCategory.RESIDENTIAL_PLOT],
        interestCategory: 'BUYER',
      }) as never,
    );

    const createRes = await request(app)
      .post('/api/marketing/audiences')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Amaravati Plot Investors',
        description: 'Capital corridor residential plot buyers.',
        preferredLocations: ['Amaravati', 'Vijayawada'],
        preferredPropertyTypes: ['RESIDENTIAL_PLOT'],
        budgetMin: 3000000,
        budgetMax: 9000000,
        interestCategory: 'BUYER',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toMatchObject({
      name: 'Amaravati Plot Investors',
      matchingAudienceCount: 96,
      consentedPreferencesOnly: true,
    });

    vi.spyOn(prisma.auditLog, 'findUnique').mockResolvedValue(
      buildSegmentLog(SEG_1_ID) as never,
    );
    vi.spyOn(prisma.userProfile, 'count').mockResolvedValue(120);
    vi.spyOn(prisma.auditLog, 'update').mockResolvedValueOnce(
      buildSegmentLog(SEG_1_ID, {
        name: 'Amaravati & Guntur Plot Buyers',
        interestCategory: 'BOTH',
      }) as never,
    );

    const patchRes = await request(app)
      .patch(`/api/marketing/audiences/${SEG_1_ID}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Amaravati & Guntur Plot Buyers',
        interestCategory: 'BOTH',
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data).toMatchObject({
      name: 'Amaravati & Guntur Plot Buyers',
      interestCategory: 'BOTH',
      matchingAudienceCount: 120,
    });

    const deleteUpdateMock = vi.fn().mockResolvedValue({});
    vi.spyOn(prisma.auditLog, 'update').mockImplementationOnce(deleteUpdateMock as never);

    const deleteRes = await request(app)
      .delete(`/api/marketing/audiences/${SEG_1_ID}`)
      .set('Authorization', `Bearer ${managerToken}`);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data).toEqual({ id: SEG_1_ID, removed: true });
    expect(deleteUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SEG_1_ID },
        data: expect.objectContaining({ action: AUDIENCE_REMOVED_ACTION }),
      }),
    );
  });
});
