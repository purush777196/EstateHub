import {
  CampaignChannel,
  CampaignStatus,
  Prisma,
} from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  MARKETING_LEAD_ACTION,
  MARKETING_LEAD_ENTITY_TYPE,
} from '../src/modules/marketing/marketingLead.service.js';
import { signAuthToken } from '../src/utils/security.js';

const MANAGER_ID = '00000000-0000-0000-0000-000000000041';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const CAMP_1_ID = '00000000-0000-0000-0000-000000009501';
const CAMP_ZERO_ID = '00000000-0000-0000-0000-000000009502';

function buildCampaignRow(
  id: string,
  overrides: Partial<{
    name: string;
    impressions: number;
    clicks: number;
    leadsGenerated: number;
    budget: number;
    spent: number;
    startDate: string;
    endDate: string;
  }> = {},
) {
  return {
    id,
    managerId: MANAGER_ID,
    name: overrides.name ?? 'Hyderabad Luxury Villa Drive',
    description: 'Performance tracking test campaign',
    channel: CampaignChannel.SEARCH,
    status: CampaignStatus.ACTIVE,
    startDate: new Date(`${overrides.startDate ?? '2026-12-01'}T00:00:00.000Z`),
    endDate: new Date(`${overrides.endDate ?? '2027-01-31'}T00:00:00.000Z`),
    budget: new Prisma.Decimal(overrides.budget ?? 200000),
    spent: new Prisma.Decimal(overrides.spent ?? 100000),
    impressions: overrides.impressions ?? 10000,
    clicks: overrides.clicks ?? 500,
    leadsGenerated: overrides.leadsGenerated ?? 4,
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
  };
}

function buildLeadLog(
  campaignId: string,
  status: 'NEW' | 'CONTACTED' | 'CONVERTED' | 'CLOSED',
  generatedDate: string,
) {
  return {
    metadata: { campaignId, status, generatedDate },
    createdAt: new Date(`${generatedDate}T10:00:00.000Z`),
  };
}

describe('PR 099 – Campaign Performance Analytics API (/api/marketing/performance)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role checks (403), and date range Zod validation (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/marketing/performance')).status).toBe(401);
    expect((await request(app).get('/api/marketing/performance/summary')).status).toBe(401);
    expect((await request(app).get('/api/marketing/performance/trends')).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    expect(
      (
        await request(app)
          .get('/api/marketing/performance')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const badDateRes = await request(app)
      .get('/api/marketing/performance?startDate=2027-02-10&endDate=2027-01-01')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(badDateRes.status).toBe(400);
  });

  it('computes CTR, conversion rate, CPL, expenditure summary, and daily/monthly trends safely including zero denominators', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.marketingCampaign, 'findMany').mockResolvedValue([
      buildCampaignRow(CAMP_1_ID, {
        name: 'Hyderabad Luxury Villa Drive',
        impressions: 10000,
        clicks: 500,
        budget: 200000,
        spent: 100000,
        leadsGenerated: 4,
        startDate: '2026-12-10',
      }),
      buildCampaignRow(CAMP_ZERO_ID, {
        name: 'New Zero-Event Campaign',
        impressions: 0,
        clicks: 0,
        budget: 50000,
        spent: 0,
        leadsGenerated: 0,
        startDate: '2026-12-15',
      }),
    ] as never);

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      buildLeadLog(CAMP_1_ID, 'CONVERTED', '2026-12-12'),
      buildLeadLog(CAMP_1_ID, 'NEW', '2026-12-12'),
      buildLeadLog(CAMP_1_ID, 'CONVERTED', '2026-12-20'),
      buildLeadLog(CAMP_1_ID, 'CONTACTED', '2027-01-05'),
    ] as never);

    const perfRes = await request(app)
      .get('/api/marketing/performance')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(perfRes.status).toBe(200);
    expect(perfRes.body.data.summary).toMatchObject({
      totalCampaigns: 2,
      totalBudget: 250000,
      totalSpent: 100000,
      remainingBudget: 150000,
      totalImpressions: 10000,
      totalClicks: 500,
      ctrPercent: 5,
      totalLeads: 4,
      convertedLeads: 2,
      conversionRatePercent: 50,
      costPerLead: 25000,
    });

    // Zero-denominator campaign must cleanly produce 0 rates without NaN/Infinity
    const zeroCamp = perfRes.body.data.campaigns.find(
      (c: { campaignId: string }) => c.campaignId === CAMP_ZERO_ID,
    );
    expect(zeroCamp).toMatchObject({
      ctrPercent: 0,
      conversionRatePercent: 0,
      costPerLead: 0,
    });

    const summaryRes = await request(app)
      .get('/api/marketing/performance/summary')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.costPerLead).toBe(25000);

    const monthlyTrendsRes = await request(app)
      .get('/api/marketing/performance/trends?granularity=monthly')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(monthlyTrendsRes.status).toBe(200);
    expect(monthlyTrendsRes.body.data.granularity).toBe('monthly');
    expect(monthlyTrendsRes.body.data.items).toEqual([
      expect.objectContaining({
        period: '2026-12',
        impressions: 10000,
        clicks: 500,
        leads: 3,
        converted: 2,
      }),
      expect.objectContaining({
        period: '2027-01',
        leads: 1,
        converted: 0,
      }),
    ]);

    // Ensure AuditLog query explicitly requested marketing lead events
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          entityType: MARKETING_LEAD_ENTITY_TYPE,
          action: MARKETING_LEAD_ACTION,
        }),
      }),
    );
  });
});
