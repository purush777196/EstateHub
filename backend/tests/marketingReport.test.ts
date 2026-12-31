import { CampaignChannel, CampaignStatus, Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { sanitizeCsvCell } from '../src/modules/marketing/marketingReport.service.js';
import { signAuthToken } from '../src/utils/security.js';

const MANAGER_ID = '00000000-0000-0000-0000-000000000041';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const CAMP_1_ID = '00000000-0000-0000-0000-000000009901';

describe('PR 100 – Marketing Reports & CSV Export API (/api/marketing/reports)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role authorization (403), and date range Zod validation (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/marketing/reports')).status).toBe(401);
    expect((await request(app).get('/api/marketing/reports/export')).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    expect(
      (
        await request(app)
          .get('/api/marketing/reports')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const badDateRes = await request(app)
      .get('/api/marketing/reports?startDate=2027-02-20&endDate=2027-01-01')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(badDateRes.status).toBe(400);
  });

  it('sanitizes formula-injection triggers in CSV cells cleanly', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+1234')).toBe('"\'+1234"');
    expect(sanitizeCsvCell('-5000')).toBe('"\'-5000"');
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
    expect(sanitizeCsvCell('\tHYPERLINK("x")')).toBe('"\'\tHYPERLINK(""x"")"');
    expect(sanitizeCsvCell('Safe Campaign')).toBe('"Safe Campaign"');
  });

  it('generates weekly/monthly reports from DB records without customer PII and exports sanitized CSV', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.marketingCampaign, 'findMany').mockResolvedValue([
      {
        id: CAMP_1_ID,
        managerId: MANAGER_ID,
        name: '=HYPERLINK("http://evil.local","Villa Promo")',
        description: 'Luxury drive',
        channel: CampaignChannel.SEARCH,
        status: CampaignStatus.ACTIVE,
        startDate: new Date('2026-12-21T00:00:00.000Z'),
        endDate: new Date('2027-01-31T00:00:00.000Z'),
        budget: new Prisma.Decimal(400000),
        spent: new Prisma.Decimal(160000),
        impressions: 12000,
        clicks: 600,
        leadsGenerated: 2,
        createdAt: new Date('2026-12-21T00:00:00.000Z'),
      },
    ] as never);

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      {
        metadata: {
          campaignId: CAMP_1_ID,
          customerName: 'Secret Buyer Name',
          customerEmail: 'private@example.com',
          customerPhone: '+91 9999988888',
          status: 'CONVERTED',
          generatedDate: '2026-12-22',
        },
        createdAt: new Date('2026-12-22T10:00:00.000Z'),
      },
      {
        metadata: {
          campaignId: CAMP_1_ID,
          customerName: 'Second Lead Name',
          customerEmail: 'second@example.com',
          status: 'NEW',
          generatedDate: '2026-12-24',
        },
        createdAt: new Date('2026-12-24T10:00:00.000Z'),
      },
    ] as never);

    const reportRes = await request(app)
      .get('/api/marketing/reports?reportType=EXPENDITURE&interval=weekly')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data).toMatchObject({
      reportType: 'EXPENDITURE',
      interval: 'weekly',
      summary: {
        totalBudget: 400000,
        totalSpent: 160000,
        totalLeads: 2,
        convertedLeads: 1,
        conversionRatePercent: 50,
        utilizationPercent: 40,
      },
    });
    expect(reportRes.body.data.periodBreakdown[0].period).toMatch(/^\d{4}-W\d{2}$/);
    const reportJsonStr = JSON.stringify(reportRes.body);
    expect(reportJsonStr).not.toContain('private@example.com');
    expect(reportJsonStr).not.toContain('+91 9999988888');
    expect(reportJsonStr).not.toContain('Secret Buyer Name');

    const exportRes = await request(app)
      .get('/api/marketing/reports/export?reportType=EXPENDITURE&interval=weekly')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toMatch(/text\/csv/i);
    expect(exportRes.headers['content-disposition']).toMatch(
      /attachment; filename="estatehub-expenditure-weekly-report\.csv"/,
    );
    // Neutralized leading '=' prevents formula execution & no PII leaked
    expect(exportRes.text).toContain('"\'=HYPERLINK(""http://evil.local"",""Villa Promo"")"');
    expect(exportRes.text).not.toContain('private@example.com');
    expect(exportRes.text).not.toContain('Secret Buyer Name');
  });
});
