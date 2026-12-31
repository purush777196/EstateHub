import { CampaignStatus, Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const MANAGER_ID = '00000000-0000-0000-0000-000000000041';
const OTHER_MANAGER_ID = '00000000-0000-0000-0000-000000000042';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const CAMP_ID = '00000000-0000-0000-0000-000000001101';

function buildMockCampaignBudgetRecord(budget: number, spent: number) {
  return {
    id: CAMP_ID,
    managerId: MANAGER_ID,
    name: 'Hyderabad Festive Drive',
    status: CampaignStatus.ACTIVE,
    budget: new Prisma.Decimal(budget),
    spent: new Prisma.Decimal(spent),
    createdAt: new Date('2026-12-20T10:00:00.000Z'),
    updatedAt: new Date('2026-12-31T05:00:00.000Z'),
    manager: {
      email: 'marketing@estatehub.demo',
      profile: { fullName: 'Neha Marketing' },
    },
  };
}

describe('PR 093 – Campaign Budget Management API (/api/marketing/campaigns/:id/budget)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), marketing manager authorization (403), ownership (403), and positive budget Zod validation (400)', async () => {
    const app = createApp();

    expect((await request(app).get(`/api/marketing/campaigns/${CAMP_ID}/budget`)).status).toBe(401);
    expect(
      (await request(app).patch(`/api/marketing/campaigns/${CAMP_ID}/budget`).send({ budget: 1000 }))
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
          .get(`/api/marketing/campaigns/${CAMP_ID}/budget`)
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    // Cross-manager blocked (403)
    vi.spyOn(prisma.marketingCampaign, 'findUnique').mockResolvedValueOnce({
      managerId: OTHER_MANAGER_ID,
    } as never);
    expect(
      (
        await request(app)
          .get(`/api/marketing/campaigns/${CAMP_ID}/budget`)
          .set('Authorization', `Bearer ${managerToken}`)
      ).status,
    ).toBe(403);

    // Zero budget rejected by Zod (400)
    vi.spyOn(prisma.marketingCampaign, 'findUnique').mockResolvedValueOnce({
      managerId: MANAGER_ID,
    } as never);
    expect(
      (
        await request(app)
          .patch(`/api/marketing/campaigns/${CAMP_ID}/budget`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ budget: 0 })
      ).status,
    ).toBe(400);
  });

  it('retrieves utilization metrics, 80% spend warning flag, and adjustment history on GET /:id/budget', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.marketingCampaign, 'findUnique')
      .mockResolvedValueOnce({ managerId: MANAGER_ID } as never)
      .mockResolvedValueOnce(buildMockCampaignBudgetRecord(200000, 170000) as never);

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValueOnce([
      {
        id: 'log-b-2',
        actorId: MANAGER_ID,
        actorRole: 'MARKETING_MANAGER',
        action: 'MARKETING_CAMPAIGN_BUDGET_UPDATED',
        entityType: 'MARKETING_CAMPAIGN',
        entityId: CAMP_ID,
        requestId: null,
        ipAddress: null,
        metadata: {
          previousBudget: 150000,
          newBudget: 200000,
          reason: 'Expanded weekend banner slots',
        },
        createdAt: new Date('2026-12-28T11:00:00.000Z'),
        actor: { email: 'marketing@estatehub.demo', profile: { fullName: 'Neha Marketing' } },
      },
    ] as never);

    const res = await request(app)
      .get(`/api/marketing/campaigns/${CAMP_ID}/budget`)
      .set('Authorization', `Bearer ${managerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      campaignId: CAMP_ID,
      allocatedBudget: 200000,
      spent: 170000,
      remainingBudget: 30000,
      utilizationPercent: 85,
      warningThresholdReached: true,
    });
    expect(res.body.data.adjustmentHistory).toHaveLength(1);
    expect(res.body.data.adjustmentHistory[0]).toMatchObject({
      previousBudget: 150000,
      newBudget: 200000,
      reason: 'Expanded weekend banner slots',
    });
  });

  it('prevents lowering budget below existing expenditure (400) and updates valid budget allocation (200)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const findUniqueSpy = vi.spyOn(prisma.marketingCampaign, 'findUnique');
    findUniqueSpy.mockResolvedValueOnce({ managerId: MANAGER_ID } as never);

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_ID,
            managerId: MANAGER_ID,
            status: CampaignStatus.ACTIVE,
            budget: new Prisma.Decimal(200000),
            spent: new Prisma.Decimal(170000),
          }),
        },
      };
      return callback(txMock);
    }) as never);

    const tooLowRes = await request(app)
      .patch(`/api/marketing/campaigns/${CAMP_ID}/budget`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ budget: 150000 });
    expect(tooLowRes.status).toBe(400);
    expect(tooLowRes.body.message).toMatch(/lower than existing campaign expenditure/i);

    // Valid budget increase -> 200
    findUniqueSpy
      .mockResolvedValueOnce({ managerId: MANAGER_ID } as never)
      .mockResolvedValueOnce(buildMockCampaignBudgetRecord(300000, 170000) as never);

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_ID,
            managerId: MANAGER_ID,
            status: CampaignStatus.ACTIVE,
            budget: new Prisma.Decimal(200000),
            spent: new Prisma.Decimal(170000),
          }),
          update: vi.fn().mockResolvedValue({ id: CAMP_ID }),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-b-2' }) },
      };
      return callback(txMock);
    }) as never);

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValueOnce([
      {
        id: 'audit-b-2',
        actorId: MANAGER_ID,
        actorRole: 'MARKETING_MANAGER',
        action: 'MARKETING_CAMPAIGN_BUDGET_UPDATED',
        entityType: 'MARKETING_CAMPAIGN',
        entityId: CAMP_ID,
        requestId: null,
        ipAddress: null,
        metadata: {
          previousBudget: 200000,
          newBudget: 300000,
          reason: 'Increased Q1 allocation',
        },
        createdAt: new Date('2026-12-31T05:00:00.000Z'),
        actor: { email: 'marketing@estatehub.demo', profile: { fullName: 'Neha Marketing' } },
      },
    ] as never);

    const okRes = await request(app)
      .patch(`/api/marketing/campaigns/${CAMP_ID}/budget`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ budget: 300000, reason: 'Increased Q1 allocation' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data).toMatchObject({
      allocatedBudget: 300000,
      spent: 170000,
      remainingBudget: 130000,
      warningThresholdReached: false,
    });
  });
});
