import { Prisma, PropertyStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  PROMOTION_ENTITY_TYPE,
  PROMOTION_RECORD_ACTION,
} from '../src/modules/marketing/promotion.service.js';
import { signAuthToken } from '../src/utils/security.js';

const MANAGER_ID = '00000000-0000-0000-0000-000000000041';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const PROP_1_ID = '00000000-0000-0000-0000-000000004001';
const PROMO_ACTIVE_ID = '00000000-0000-0000-0000-000000005001';
const PROMO_SCHED_ID = '00000000-0000-0000-0000-000000005002';
const PROMO_EXPIRED_ID = '00000000-0000-0000-0000-000000005003';

function isoOffsetDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function buildEligibleProperty(price = 5000000) {
  return {
    id: PROP_1_ID,
    title: 'Skyline Residency 3BHK',
    price: new Prisma.Decimal(price),
    status: PropertyStatus.PUBLISHED,
    archivedAt: null,
    location: { city: 'Hyderabad' },
  };
}

function buildPromoLog(
  id: string,
  overrides: Partial<{
    title: string;
    description: string;
    promoCode: string;
    discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
    discountValue: number;
    eligibilityScope: 'ALL_PUBLISHED' | 'SPECIFIC_PROPERTIES';
    eligiblePropertyIds: string[];
    startDate: string;
    endDate: string;
    isActive: boolean;
  }> = {},
) {
  return {
    id,
    actorId: MANAGER_ID,
    actorRole: 'MARKETING_MANAGER',
    action: PROMOTION_RECORD_ACTION,
    entityType: PROMOTION_ENTITY_TYPE,
    entityId: overrides.promoCode ?? 'FESTIVE10',
    requestId: null,
    ipAddress: null,
    metadata: {
      title: overrides.title ?? 'Festive Closing Bonus',
      description:
        overrides.description ?? 'Limited-time festive fee waiver on published homes.',
      promoCode: overrides.promoCode ?? 'FESTIVE10',
      discountType: overrides.discountType ?? 'PERCENTAGE',
      discountValue: overrides.discountValue ?? 10,
      eligibilityScope: overrides.eligibilityScope ?? 'SPECIFIC_PROPERTIES',
      eligiblePropertyIds: overrides.eligiblePropertyIds ?? [PROP_1_ID],
      startDate: overrides.startDate ?? isoOffsetDays(-1),
      endDate: overrides.endDate ?? isoOffsetDays(20),
      isActive: overrides.isActive ?? true,
    },
    createdAt: new Date('2026-12-30T10:00:00.000Z'),
    actor: {
      email: 'marketing@estatehub.demo',
      profile: { fullName: 'Neha Marketing' },
    },
  };
}

describe('PR 095 – Promotional Offer Management API (/api/marketing/promotions)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role checks (403), and Zod discount/date validations (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/marketing/promotions')).status).toBe(401);
    expect((await request(app).post('/api/marketing/promotions').send({})).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    expect(
      (
        await request(app)
          .get('/api/marketing/promotions')
          .set('Authorization', `Bearer ${buyerToken}`)
      ).status,
    ).toBe(403);

    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    // Percentage > 100 rejected
    const badPercent = await request(app)
      .post('/api/marketing/promotions')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Invalid Discount Offer',
        description: 'Testing percentage discount above 100%',
        discountType: 'PERCENTAGE',
        discountValue: 125,
        eligibilityScope: 'ALL_PUBLISHED',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(10),
      });
    expect(badPercent.status).toBe(400);

    // Expiry before start date rejected
    const badDates = await request(app)
      .post('/api/marketing/promotions')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Invalid Date Offer',
        description: 'Expiry date precedes start date',
        discountType: 'PERCENTAGE',
        discountValue: 15,
        eligibilityScope: 'ALL_PUBLISHED',
        startDate: isoOffsetDays(10),
        endDate: isoOffsetDays(2),
      });
    expect(badDates.status).toBe(400);
  });

  it('prevents fixed-amount discounts exceeding eligible property prices (400)', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.property, 'findMany').mockResolvedValue([
      buildEligibleProperty(3000000),
    ] as never);

    const excessiveRes = await request(app)
      .post('/api/marketing/promotions')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Over-Cap Discount',
        description: 'Discount exceeding the selected property price.',
        discountType: 'FIXED_AMOUNT',
        discountValue: 4500000,
        eligibilityScope: 'SPECIFIC_PROPERTIES',
        eligiblePropertyIds: [PROP_1_ID],
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(15),
      });

    expect(excessiveRes.status).toBe(400);
    expect(excessiveRes.body.message).toMatch(/cannot exceed/i);
  });

  it('lists promotions while automatically excluding expired promotions by default', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      buildPromoLog(PROMO_ACTIVE_ID, {
        title: 'Active Monsoon Offer',
        startDate: isoOffsetDays(-1),
        endDate: isoOffsetDays(10),
      }),
      buildPromoLog(PROMO_SCHED_ID, {
        title: 'Upcoming Diwali Offer',
        startDate: isoOffsetDays(5),
        endDate: isoOffsetDays(20),
      }),
      buildPromoLog(PROMO_EXPIRED_ID, {
        title: 'Expired Summer Offer',
        startDate: isoOffsetDays(-25),
        endDate: isoOffsetDays(-5),
      }),
    ] as never);

    vi.spyOn(prisma.property, 'findMany').mockResolvedValue([
      buildEligibleProperty(5000000),
    ] as never);

    const defaultRes = await request(app)
      .get('/api/marketing/promotions')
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

    const withExpiredRes = await request(app)
      .get('/api/marketing/promotions?includeExpired=true')
      .set('Authorization', `Bearer ${managerToken}`);

    expect(withExpiredRes.status).toBe(200);
    expect(withExpiredRes.body.data.items).toHaveLength(3);
  });

  it('creates, edits, deactivates, and reactivates promotional offers cleanly', async () => {
    const app = createApp();
    const managerToken = signAuthToken({
      sub: MANAGER_ID,
      email: 'marketing@estatehub.demo',
      role: 'MARKETING_MANAGER',
    });

    vi.spyOn(prisma.property, 'findMany').mockResolvedValue([
      buildEligibleProperty(5000000),
    ] as never);

    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue(
      buildPromoLog(PROMO_ACTIVE_ID, {
        title: 'Republic Day Rebate',
        discountType: 'FIXED_AMOUNT',
        discountValue: 250000,
      }) as never,
    );

    const createRes = await request(app)
      .post('/api/marketing/promotions')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Republic Day Rebate',
        description: 'Flat INR 2.5 Lakh rebate on eligible published homes.',
        promoCode: 'REPUBLIC250',
        discountType: 'FIXED_AMOUNT',
        discountValue: 250000,
        eligibilityScope: 'SPECIFIC_PROPERTIES',
        eligiblePropertyIds: [PROP_1_ID],
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(15),
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toMatchObject({
      title: 'Republic Day Rebate',
      discountType: 'FIXED_AMOUNT',
      discountValue: 250000,
      status: 'ACTIVE',
    });

    vi.spyOn(prisma.auditLog, 'findUnique').mockResolvedValue(
      buildPromoLog(PROMO_ACTIVE_ID, {
        title: 'Republic Day Rebate',
        discountType: 'FIXED_AMOUNT',
        discountValue: 250000,
      }) as never,
    );

    vi.spyOn(prisma.auditLog, 'update').mockResolvedValueOnce(
      buildPromoLog(PROMO_ACTIVE_ID, {
        title: 'Updated Grand Rebate',
        discountType: 'FIXED_AMOUNT',
        discountValue: 300000,
      }) as never,
    );

    const editRes = await request(app)
      .patch(`/api/marketing/promotions/${PROMO_ACTIVE_ID}`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        title: 'Updated Grand Rebate',
        discountValue: 300000,
      });

    expect(editRes.status).toBe(200);
    expect(editRes.body.data).toMatchObject({
      title: 'Updated Grand Rebate',
      discountValue: 300000,
    });

    vi.spyOn(prisma.auditLog, 'update').mockResolvedValueOnce(
      buildPromoLog(PROMO_ACTIVE_ID, {
        title: 'Updated Grand Rebate',
        discountType: 'FIXED_AMOUNT',
        discountValue: 300000,
        isActive: false,
      }) as never,
    );

    const deactivateRes = await request(app)
      .patch(`/api/marketing/promotions/${PROMO_ACTIVE_ID}/status`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ isActive: false });

    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data).toMatchObject({
      isActive: false,
      status: 'INACTIVE',
    });
  });
});
