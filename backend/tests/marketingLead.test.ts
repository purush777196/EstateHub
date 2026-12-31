import { CampaignStatus } from '@prisma/client';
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
const CAMP_1_ID = '00000000-0000-0000-0000-000000009001';
const CAMP_ARCHIVED_ID = '00000000-0000-0000-0000-000000009002';
const LEAD_1_ID = '00000000-0000-0000-0000-000000009101';
const LEAD_2_ID = '00000000-0000-0000-0000-000000009102';

function buildLeadLog(
  id: string,
  overrides: Partial<{
    campaignId: string;
    customerName: string;
    customerEmail: string;
    source:
      | 'SEARCH_ADS'
      | 'SOCIAL_MEDIA'
      | 'EMAIL_CAMPAIGN'
      | 'FEATURED_BANNER'
      | 'ORGANIC_PORTAL'
      | 'REFERRAL';
    status: 'NEW' | 'CONTACTED' | 'CONVERTED' | 'CLOSED';
  }> = {},
) {
  const email = overrides.customerEmail ?? 'arjun.rao@example.com';
  return {
    id,
    actorId: MANAGER_ID,
    actorRole: 'MARKETING_MANAGER',
    action: MARKETING_LEAD_ACTION,
    entityType: MARKETING_LEAD_ENTITY_TYPE,
    entityId: overrides.campaignId ?? CAMP_1_ID,
    requestId: null,
    ipAddress: null,
    metadata: {
      campaignId: overrides.campaignId ?? CAMP_1_ID,
      customerName: overrides.customerName ?? 'Arjun Rao',
      customerEmail: email,
      normalizedEmail: email.toLowerCase(),
      source: overrides.source ?? 'SEARCH_ADS',
      status: overrides.status ?? 'NEW',
      consentGranted: true,
      consentTimestamp: '2026-12-30T10:00:00.000Z',
      propertyInterest: 'Jubilee Hills Villa',
      generatedDate: '2026-12-30',
    },
    createdAt: new Date('2026-12-30T10:00:00.000Z'),
  };
}

describe('PR 098 – Campaign Lead Generation Tracking API (/api/marketing/leads)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role checks (403), and consented lead Zod validation (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/marketing/leads')).status).toBe(401);
    expect((await request(app).get('/api/marketing/leads/summary')).status).toBe(401);
    expect((await request(app).post('/api/marketing/leads').send({})).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    expect(
      (
        await request(app)
          .get('/api/marketing/leads')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    // Missing explicit consent must fail 400
    const noConsentRes = await request(app)
      .post('/api/marketing/leads')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        campaignId: CAMP_1_ID,
        customerName: 'Unconsented Lead',
        customerEmail: 'test@example.com',
        source: 'SEARCH_ADS',
        consentGranted: false,
      });

    expect(noConsentRes.status).toBe(400);
  });

  it('calculates actual DB lead counts and conversion percentage on GET /leads and GET /leads/summary', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      buildLeadLog(LEAD_1_ID, {
        customerEmail: 'one@example.com',
        source: 'SEARCH_ADS',
        status: 'CONVERTED',
      }),
      buildLeadLog(LEAD_2_ID, {
        customerEmail: 'two@example.com',
        source: 'SOCIAL_MEDIA',
        status: 'NEW',
      }),
    ] as never);

    vi.spyOn(prisma.marketingCampaign, 'findMany').mockResolvedValue([
      {
        id: CAMP_1_ID,
        name: 'Hyderabad Festive Villa Showcase',
        status: CampaignStatus.ACTIVE,
      },
    ] as never);

    const listRes = await request(app)
      .get('/api/marketing/leads')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(2);
    expect(listRes.body.data.summary).toMatchObject({
      totalLeads: 2,
      conversionRatePercent: 50,
      byStatus: { NEW: 1, CONTACTED: 0, CONVERTED: 1, CLOSED: 0 },
    });

    const summaryRes = await request(app)
      .get('/api/marketing/leads/summary')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.totalLeads).toBe(2);
    expect(summaryRes.body.data.conversionRatePercent).toBe(50);
    expect(summaryRes.body.data.byCampaign[0]).toMatchObject({
      campaignId: CAMP_1_ID,
      leadCount: 2,
      convertedCount: 1,
      conversionRatePercent: 50,
    });
  });

  it('rejects archived campaigns (400) and duplicate customer emails per campaign (409)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      fn: (tx: unknown) => Promise<unknown>,
    ) =>
      fn({
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_ARCHIVED_ID,
            name: 'Old Campaign',
            status: CampaignStatus.ARCHIVED,
          }),
        },
      })) as never);

    const archivedRes = await request(app)
      .post('/api/marketing/leads')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        campaignId: CAMP_ARCHIVED_ID,
        customerName: 'Arjun Rao',
        customerEmail: 'arjun.rao@example.com',
        source: 'SEARCH_ADS',
        consentGranted: true,
      });
    expect(archivedRes.status).toBe(400);

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      fn: (tx: unknown) => Promise<unknown>,
    ) =>
      fn({
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_1_ID,
            name: 'Hyderabad Festive Villa Showcase',
            status: CampaignStatus.ACTIVE,
          }),
        },
        auditLog: {
          findMany: vi.fn().mockResolvedValue([
            buildLeadLog(LEAD_1_ID, { customerEmail: 'arjun.rao@example.com' }),
          ]),
        },
      })) as never);

    const duplicateRes = await request(app)
      .post('/api/marketing/leads')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        campaignId: CAMP_1_ID,
        customerName: 'Arjun Rao',
        customerEmail: 'ARJUN.RAO@example.com',
        source: 'SEARCH_ADS',
        consentGranted: true,
      });
    expect(duplicateRes.status).toBe(409);
  });

  it('records consented lead with campaign counter increment and validates status transitions', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    const campaignUpdateMock = vi.fn().mockResolvedValue({});

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      fn: (tx: unknown) => Promise<unknown>,
    ) =>
      fn({
        marketingCampaign: {
          findUnique: vi.fn().mockResolvedValue({
            id: CAMP_1_ID,
            name: 'Hyderabad Festive Villa Showcase',
            status: CampaignStatus.ACTIVE,
          }),
          update: campaignUpdateMock,
        },
        auditLog: {
          findMany: vi.fn().mockResolvedValue([]),
          create: vi.fn().mockResolvedValue(buildLeadLog(LEAD_1_ID)),
        },
      })) as never);

    const createRes = await request(app)
      .post('/api/marketing/leads')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        campaignId: CAMP_1_ID,
        customerName: 'Arjun Rao',
        customerEmail: 'arjun.rao@example.com',
        source: 'SEARCH_ADS',
        consentGranted: true,
        propertyInterest: 'Jubilee Hills Villa',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toMatchObject({
      campaignId: CAMP_1_ID,
      customerName: 'Arjun Rao',
      status: 'NEW',
      consentGranted: true,
    });
    expect(campaignUpdateMock).toHaveBeenCalledWith({
      where: { id: CAMP_1_ID },
      data: { leadsGenerated: { increment: 1 } },
    });

    // Update NEW -> CONTACTED
    vi.spyOn(prisma.auditLog, 'findUnique').mockResolvedValueOnce(
      buildLeadLog(LEAD_1_ID, { status: 'NEW' }) as never,
    );
    vi.spyOn(prisma.auditLog, 'update').mockResolvedValueOnce(
      buildLeadLog(LEAD_1_ID, { status: 'CONTACTED' }) as never,
    );
    vi.spyOn(prisma.marketingCampaign, 'findUnique').mockResolvedValueOnce({
      id: CAMP_1_ID,
      name: 'Hyderabad Festive Villa Showcase',
      status: CampaignStatus.ACTIVE,
    } as never);

    const patchRes = await request(app)
      .patch(`/api/marketing/leads/${LEAD_1_ID}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'CONTACTED' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('CONTACTED');

    // Invalid CLOSED -> NEW transition rejected (400)
    vi.spyOn(prisma.auditLog, 'findUnique').mockResolvedValueOnce(
      buildLeadLog(LEAD_1_ID, { status: 'CLOSED' }) as never,
    );

    const invalidPatch = await request(app)
      .patch(`/api/marketing/leads/${LEAD_1_ID}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ status: 'NEW' });

    expect(invalidPatch.status).toBe(400);
  });
});
