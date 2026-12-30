import {
  BookingStatus,
  MilestoneStatus,
  Prisma,
  PurchaseStatus,
} from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const OTHER_BUYER_ID = '00000000-0000-0000-0000-000000000099';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const PROPERTY_ID = '00000000-0000-0000-0000-000000000101';
const PURCHASE_ID = '00000000-0000-0000-0000-000000000501';

function buildMockPurchase() {
  return {
    id: PURCHASE_ID,
    propertyId: PROPERTY_ID,
    buyerId: BUYER_ID,
    sellerId: SELLER_ID,
    agreedAmount: new Prisma.Decimal(10000000),
    bookingStatus: BookingStatus.CONFIRMED,
    purchaseStatus: PurchaseStatus.LOAN_SANCTIONED,
    progressPercent: 75,
    documentationChecklist: [
      { key: 'kyc', label: 'Buyer KYC & PAN', completed: true },
      { key: 'sale-deed', label: 'Sale Agreement Review', completed: true },
      { key: 'loan', label: 'Loan Sanction Letter', completed: true },
      { key: 'registration', label: 'Final Registration', completed: false },
    ],
    purchasedAt: new Date('2026-12-20T10:00:00Z'),
    updatedAt: new Date('2026-12-28T10:00:00Z'),
    property: {
      id: PROPERTY_ID,
      title: 'Emerald Sky Residence',
      location: { city: 'Vijayawada', locality: 'Benz Circle' },
    },
    buyer: {
      id: BUYER_ID,
      email: 'buyer@estatehub.demo',
      profile: { fullName: 'Aarav Reddy' },
    },
    seller: {
      id: SELLER_ID,
      email: 'seller@estatehub.demo',
      profile: { fullName: 'Kiran Seller' },
    },
    milestones: [
      {
        id: 'ms-1',
        purchaseId: PURCHASE_ID,
        title: 'Token Booking Advance',
        description: '10% booking token',
        amount: new Prisma.Decimal(1000000),
        dueDate: new Date('2026-12-20T00:00:00Z'),
        paidAt: new Date('2026-12-20T11:00:00Z'),
        status: MilestoneStatus.COMPLETED,
        sortOrder: 1,
        createdAt: new Date('2026-12-20T10:00:00Z'),
      },
      {
        id: 'ms-2',
        purchaseId: PURCHASE_ID,
        title: 'Loan Disbursement Tranche',
        description: '70% loan disbursement',
        amount: new Prisma.Decimal(7000000),
        dueDate: new Date('2027-01-15T00:00:00Z'),
        paidAt: null,
        status: MilestoneStatus.IN_PROGRESS,
        sortOrder: 2,
        createdAt: new Date('2026-12-20T10:00:00Z'),
      },
    ],
  };
}

describe('PR 010 – Buyer Purchase Tracking API (/api/buyer/purchases)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-buyer roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/buyer/purchases')).status).toBe(401);
    expect((await request(app).get(`/api/buyer/purchases/${PURCHASE_ID}`)).status).toBe(401);
    expect((await request(app).get(`/api/buyer/purchases/${PURCHASE_ID}/milestones`)).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/buyer/purchases')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('returns buyer purchase records and enforces ownership on :id and :id/milestones', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.propertyPurchase, 'findMany').mockResolvedValueOnce([
      buildMockPurchase(),
    ] as never);

    const listRes = await request(app)
      .get('/api/buyer/purchases')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.count).toBe(1);
    expect(listRes.body.data.items[0]).toMatchObject({
      id: PURCHASE_ID,
      agreedAmount: 10000000,
      paidAmount: 1000000,
      remainingAmount: 9000000,
      bookingStatus: 'CONFIRMED',
      progressPercent: 75,
    });

    // Ownership block for another buyer's purchase
    vi.spyOn(prisma.propertyPurchase, 'findUnique').mockResolvedValueOnce({
      buyerId: OTHER_BUYER_ID,
    } as never);

    const forbiddenDetail = await request(app)
      .get(`/api/buyer/purchases/${PURCHASE_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(forbiddenDetail.status).toBe(403);

    // Purchase detail
    vi.spyOn(prisma.propertyPurchase, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce(buildMockPurchase() as never);

    const detailRes = await request(app)
      .get(`/api/buyer/purchases/${PURCHASE_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.documentationChecklist).toHaveLength(4);

    // Purchase milestones
    vi.spyOn(prisma.propertyPurchase, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce(buildMockPurchase() as never);

    const msRes = await request(app)
      .get(`/api/buyer/purchases/${PURCHASE_ID}/milestones`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(msRes.status).toBe(200);
    expect(msRes.body.data).toMatchObject({
      purchaseId: PURCHASE_ID,
      agreedAmount: 10000000,
      paidAmount: 1000000,
      remainingAmount: 9000000,
      completedCount: 1,
      totalCount: 2,
    });
  });

  it('rejects invalid UUID params with 400 validation failed', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    const badRes = await request(app)
      .get('/api/buyer/purchases/not-a-uuid')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(badRes.status).toBe(400);
    expect(badRes.body.message).toBe('Validation failed');
  });
});
