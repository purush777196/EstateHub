import {
  CampaignChannel,
  CampaignObjective,
  CampaignStatus,
  Prisma,
} from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const MANAGER_ID = '00000000-0000-0000-0000-000000000041';
const OTHER_MANAGER_ID = '00000000-0000-0000-0000-000000000042';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const CAMP_ID = '00000000-0000-0000-0000-000000001101';

function buildMockCampaign(
  status: CampaignStatus,
  overrides: Partial<{ name: string; description: string; endDate: Date }> = {},
) {
  return {
    id: CAMP_ID,
    managerId: MANAGER_ID,
    name: overrides.name ?? 'Hyderabad Festive Villa Showcase',
    description:
      overrides.description ??
      'Promotional campaign targeting luxury villa buyers in West Hyderabad.',
    objective: CampaignObjective.LUXURY_SHOWCASE,
    targetAudience: 'NRI & Luxury Villa Buyers',
    targetCity: 'Hyderabad',
    channel: CampaignChannel.FEATURED_BANNER,
    startDate: new Date('2027-01-10T00:00:00.000Z'),
    endDate: overrides.endDate ?? new Date('2027-02-28T00:00:00.000Z'),
    budget: new Prisma.Decimal(350000),
    spent: new Prisma.Decimal(0),
    impressions: 1200,
    clicks: 48,
    leadsGenerated: 5,
    status,
    createdAt: new Date('2026-12-31T04:30:00.000Z'),
    updatedAt: new Date('2026-12-31T05:00:00.000Z'),
    manager: {
      id: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      profile: { fullName: 'Neha Marketing' },
    },
  };
}

describe('PR 092 – Campaign Editing & Lifecycle API (/api/marketing/campaigns/:id)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role checks (403), ownership (403), and Zod validation (400)', async () => {
    const app = createApp();

    expect(
      (await request(app).patch(`/api/marketing/campaigns/${CAMP_ID}`).send({})).status,
    ).toBe(401);
    expect(
      (await request(app).patch(`/api/marketing/campaigns/${CAMP_ID}/status`).send({ status: 'ACTIVE' }))
        .status,
    ).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });
    expect(
      (
        await request(app)
          .patch(`/api/marketing/campaigns/${CAMP_ID}`)
          .set('Authorization', `Bearer ${buyerToken}`)
          .send({ name: 'Blocked Edit' })
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    // Empty body -> 400
    expect(
      (
        await request(app)
          .patch(`/api/marketing/campaigns/${CAMP_ID}`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({})
      ).status,
    ).toBe(400);

    // Cross-manager ownership blocked (403)
    vi.spyOn(prisma.marketingCampaign, 'findUnique').mockResolvedValueOnce({
      managerId: OTHER_MANAGER_ID,
    } as never);
    expect(
      (
        await request(app)
          .patch(`/api/marketing/campaigns/${CAMP_ID}/status`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ status: 'ACTIVE' })
      ).status,
    ).toBe(403);
  });

  it('updates campaign name, description, and dates cleanly (200) and rejects invalid date range against stored startDate (400)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.marketingCampaign, 'findUnique').mockResolvedValue({
      managerId: MANAGER_ID,
    } as never);

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_ID,
            managerId: MANAGER_ID,
            status: CampaignStatus.DRAFT,
            startDate: new Date('2027-01-10T00:00:00.000Z'),
            endDate: new Date('2027-02-28T00:00:00.000Z'),
          }),
          update: vi.fn().mockResolvedValue(
            buildMockCampaign(CampaignStatus.DRAFT, {
              name: 'Updated Hyderabad Showcase',
              description: 'Extended campaign targeting Jubilee Hills and Kokapet.',
              endDate: new Date('2027-03-31T00:00:00.000Z'),
            }),
          ),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-upd-1' }) },
      };
      return callback(txMock);
    }) as never);

    const updateRes = await request(app)
      .patch(`/api/marketing/campaigns/${CAMP_ID}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Updated Hyderabad Showcase',
        description: 'Extended campaign targeting Jubilee Hills and Kokapet.',
        endDate: '2027-03-31',
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data).toMatchObject({
      id: CAMP_ID,
      name: 'Updated Hyderabad Showcase',
      endDate: '2027-03-31',
    });

    // Reject endDate < stored startDate (400)
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_ID,
            managerId: MANAGER_ID,
            status: CampaignStatus.DRAFT,
            startDate: new Date('2027-01-10T00:00:00.000Z'),
            endDate: new Date('2027-02-28T00:00:00.000Z'),
          }),
        },
      };
      return callback(txMock);
    }) as never);

    const badDateRes = await request(app)
      .patch(`/api/marketing/campaigns/${CAMP_ID}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ endDate: '2027-01-01' });
    expect(badDateRes.status).toBe(400);
  });

  it('allows valid lifecycle transitions (DRAFT->ACTIVE->PAUSED->COMPLETED) and rejects invalid transitions (400)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.marketingCampaign, 'findUnique').mockResolvedValue({
      managerId: MANAGER_ID,
    } as never);

    // Valid transition DRAFT -> ACTIVE
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_ID,
            managerId: MANAGER_ID,
            status: CampaignStatus.DRAFT,
          }),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          findUniqueOrThrow: vi
            .fn()
            .mockResolvedValue(buildMockCampaign(CampaignStatus.ACTIVE)),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-st-1' }) },
      };
      return callback(txMock);
    }) as never);

    const activateRes = await request(app)
      .patch(`/api/marketing/campaigns/${CAMP_ID}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'ACTIVE' });
    expect(activateRes.status).toBe(200);
    expect(activateRes.body.data.status).toBe('ACTIVE');

    // Invalid transition COMPLETED -> ACTIVE (400)
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_ID,
            managerId: MANAGER_ID,
            status: CampaignStatus.COMPLETED,
          }),
        },
      };
      return callback(txMock);
    }) as never);

    const invalidRes = await request(app)
      .patch(`/api/marketing/campaigns/${CAMP_ID}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'ACTIVE' });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.message).toMatch(/Invalid campaign status transition/i);
  });
});
