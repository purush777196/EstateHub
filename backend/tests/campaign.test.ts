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
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const CAMP_ID = '00000000-0000-0000-0000-000000001101';

function buildMockCampaign(status: CampaignStatus = CampaignStatus.DRAFT) {
  return {
    id: CAMP_ID,
    managerId: MANAGER_ID,
    name: 'Hyderabad Festive Villa Showcase',
    description: 'Promotional campaign targeting luxury villa buyers in West Hyderabad.',
    objective: CampaignObjective.LUXURY_SHOWCASE,
    targetAudience: 'NRI & Luxury Villa Buyers',
    targetCity: 'Hyderabad',
    channel: CampaignChannel.FEATURED_BANNER,
    startDate: new Date('2027-01-10T00:00:00.000Z'),
    endDate: new Date('2027-02-28T00:00:00.000Z'),
    budget: new Prisma.Decimal(350000),
    spent: new Prisma.Decimal(0),
    impressions: 0,
    clicks: 0,
    leadsGenerated: 0,
    status,
    createdAt: new Date('2026-12-31T04:30:00.000Z'),
    updatedAt: new Date('2026-12-31T04:30:00.000Z'),
    manager: {
      id: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      profile: { fullName: 'Neha Marketing' },
    },
  };
}

describe('PR 091 – Marketing Campaign Creation API (/api/marketing/campaigns)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces authentication (401) and marketing manager authorization (403)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/marketing/campaigns')).status).toBe(401);
    expect((await request(app).post('/api/marketing/campaigns').send({})).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    expect(
      (
        await request(app)
          .get('/api/marketing/campaigns')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .post('/api/marketing/campaigns')
          .set('Authorization', `Bearer ${buyerToken}`)
          .send({})
      ).status,
    ).toBe(403);
  });

  it('validates positive budgets and date ranges using Zod (400)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: MANAGER_ID } as never);

    // Zero / negative budget -> 400
    const badBudget = await request(app)
      .post('/api/marketing/campaigns')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Winter Campaign',
        description: 'Targeted property campaign across Bengaluru.',
        objective: 'LEAD_GENERATION',
        targetAudience: 'IT Park Rental Seekers',
        targetCity: 'Bengaluru',
        channel: 'SOCIAL',
        startDate: '2027-01-10',
        endDate: '2027-02-10',
        budget: 0,
      });
    expect(badBudget.status).toBe(400);

    // End date before start date -> 400
    const badDates = await request(app)
      .post('/api/marketing/campaigns')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Winter Campaign',
        description: 'Targeted property campaign across Bengaluru.',
        objective: 'LEAD_GENERATION',
        targetAudience: 'IT Park Rental Seekers',
        targetCity: 'Bengaluru',
        channel: 'SOCIAL',
        startDate: '2027-03-10',
        endDate: '2027-02-10',
        budget: 150000,
      });
    expect(badDates.status).toBe(400);
  });

  it('persists new marketing campaign in PostgreSQL with initial status DRAFT (201) and lists campaigns (200)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: MANAGER_ID } as never);

    let capturedStatus: CampaignStatus | undefined;
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        marketingCampaign: {
          create: vi.fn().mockImplementation((args: { data: { status: CampaignStatus } }) => {
            capturedStatus = args.data.status;
            return Promise.resolve(buildMockCampaign(CampaignStatus.DRAFT));
          }),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-camp-1' }) },
      };
      return callback(txMock);
    }) as never);

    const createRes = await request(app)
      .post('/api/marketing/campaigns')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Hyderabad Festive Villa Showcase',
        description: 'Promotional campaign targeting luxury villa buyers in West Hyderabad.',
        objective: 'LUXURY_SHOWCASE',
        targetAudience: 'NRI & Luxury Villa Buyers',
        targetCity: 'Hyderabad',
        channel: 'FEATURED_BANNER',
        startDate: '2027-01-10',
        endDate: '2027-02-28',
        budget: 350000,
      });

    expect(createRes.status).toBe(201);
    expect(capturedStatus).toBe(CampaignStatus.DRAFT);
    expect(createRes.body.data).toMatchObject({
      id: CAMP_ID,
      status: 'DRAFT',
      budget: 350000,
      targetAudience: 'NRI & Luxury Villa Buyers',
    });

    vi.spyOn(prisma.marketingCampaign, 'findMany').mockResolvedValueOnce([
      buildMockCampaign(CampaignStatus.DRAFT),
    ] as never);

    const listRes = await request(app)
      .get('/api/marketing/campaigns?status=DRAFT')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.count).toBe(1);
    expect(listRes.body.data.items[0].status).toBe('DRAFT');
  });
});
