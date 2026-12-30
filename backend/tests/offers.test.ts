import { OfferStatus, Prisma, PropertyListingType } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const OTHER_BUYER_ID = '00000000-0000-0000-0000-000000000099';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const PROPERTY_ID = '00000000-0000-0000-0000-000000000101';
const OFFER_ID = '00000000-0000-0000-0000-000000000401';

function buildMockOffer(overrides: Record<string, unknown> = {}) {
  return {
    id: OFFER_ID,
    propertyId: PROPERTY_ID,
    buyerId: BUYER_ID,
    sellerId: SELLER_ID,
    askingPrice: new Prisma.Decimal(9000000),
    offerAmount: new Prisma.Decimal(8500000),
    counterAmount: null,
    status: OfferStatus.SUBMITTED,
    message: '30-day closing',
    createdAt: new Date('2026-12-30T10:00:00Z'),
    updatedAt: new Date('2026-12-30T10:00:00Z'),
    property: {
      id: PROPERTY_ID,
      title: 'Emerald Sky Residence',
      price: new Prisma.Decimal(9000000),
      listingType: PropertyListingType.SALE,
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
      role: 'SELLER',
      profile: { fullName: 'Kiran Seller' },
    },
    timeline: [
      {
        id: 'evt-1',
        offerId: OFFER_ID,
        actorId: BUYER_ID,
        actorName: 'Aarav Reddy',
        action: 'Submitted purchase offer of Rs. 85,00,000',
        amount: new Prisma.Decimal(8500000),
        note: '30-day closing',
        createdAt: new Date('2026-12-30T10:00:00Z'),
      },
    ],
    ...overrides,
  };
}

describe('PR 009 – Buyer Purchase Offers & Negotiation API (/api/buyer/offers)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-buyer roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/buyer/offers')).status).toBe(401);
    expect((await request(app).post('/api/buyer/offers').send({})).status).toBe(401);
    expect((await request(app).get(`/api/buyer/offers/${OFFER_ID}`)).status).toBe(401);
    expect((await request(app).patch(`/api/buyer/offers/${OFFER_ID}/withdraw`).send({})).status).toBe(401);
    expect((await request(app).post(`/api/buyer/offers/${OFFER_ID}/respond`).send({})).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/buyer/offers')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('validates positive offer amount with Zod (400) and prevents duplicate active offers (409)', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);

    const zeroOffer = await request(app)
      .post('/api/buyer/offers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ propertyId: PROPERTY_ID, offerAmount: 0 });
    expect(zeroOffer.status).toBe(400);

    const negativeOffer = await request(app)
      .post('/api/buyer/offers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ propertyId: PROPERTY_ID, offerAmount: -50000 });
    expect(negativeOffer.status).toBe(400);

    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: PROPERTY_ID,
      title: 'Emerald Sky Residence',
      price: new Prisma.Decimal(9000000),
      listingType: PropertyListingType.SALE,
      ownerId: SELLER_ID,
      agentId: null,
    } as never);
    vi.spyOn(prisma.purchaseOffer, 'findFirst').mockResolvedValueOnce({ id: OFFER_ID } as never);

    const duplicateRes = await request(app)
      .post('/api/buyer/offers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ propertyId: PROPERTY_ID, offerAmount: 8500000 });

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.message).toMatch(/already have an active offer/i);
  });

  it('submits a purchase offer (201), lists offers, and enforces ownership on GET /:id', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique')
      .mockResolvedValueOnce({ id: BUYER_ID } as never)
      .mockResolvedValueOnce({
        email: 'buyer@estatehub.demo',
        profile: { fullName: 'Aarav Reddy' },
      } as never);
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: PROPERTY_ID,
      title: 'Emerald Sky Residence',
      price: new Prisma.Decimal(9000000),
      listingType: PropertyListingType.SALE,
      ownerId: SELLER_ID,
      agentId: null,
    } as never);
    vi.spyOn(prisma.purchaseOffer, 'findFirst').mockResolvedValueOnce(null);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        purchaseOffer: {
          create: vi.fn().mockResolvedValue(buildMockOffer()),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-1' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) },
      };
      return callback(txMock);
    }) as never);

    const createRes = await request(app)
      .post('/api/buyer/offers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ propertyId: PROPERTY_ID, offerAmount: 8500000, message: '30-day closing' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('SUBMITTED');
    expect(createRes.body.data.timeline).toHaveLength(1);

    // Ownership block on another buyer's offer
    vi.spyOn(prisma.purchaseOffer, 'findUnique').mockResolvedValueOnce({
      buyerId: OTHER_BUYER_ID,
    } as never);

    const forbiddenDetail = await request(app)
      .get(`/api/buyer/offers/${OFFER_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(forbiddenDetail.status).toBe(403);

    // Owned offer detail
    vi.spyOn(prisma.purchaseOffer, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce(buildMockOffer() as never);

    const detailRes = await request(app)
      .get(`/api/buyer/offers/${OFFER_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.offerAmount).toBe(8500000);
  });

  it('withdraws eligible offers and processes counteroffer responses with timeline & valid transitions', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    // Withdraw eligible SUBMITTED offer
    vi.spyOn(prisma.purchaseOffer, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce({
        id: OFFER_ID,
        buyerId: BUYER_ID,
        sellerId: SELLER_ID,
        status: OfferStatus.SUBMITTED,
        property: { title: 'Emerald Sky Residence' },
        buyer: { email: 'buyer@estatehub.demo', profile: { fullName: 'Aarav Reddy' } },
      } as never);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        purchaseOffer: {
          update: vi.fn().mockResolvedValue(
            buildMockOffer({ status: OfferStatus.WITHDRAWN }),
          ),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-w' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-w' }) },
      };
      return callback(txMock);
    }) as never);

    const withdrawRes = await request(app)
      .patch(`/api/buyer/offers/${OFFER_ID}/withdraw`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ reason: 'Found another unit' });

    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.data.status).toBe('WITHDRAWN');

    // Reject responding to non-COUNTERED offer
    vi.spyOn(prisma.purchaseOffer, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce({
        id: OFFER_ID,
        buyerId: BUYER_ID,
        sellerId: SELLER_ID,
        status: OfferStatus.SUBMITTED,
        offerAmount: new Prisma.Decimal(8500000),
        counterAmount: null,
        property: { title: 'Emerald Sky Residence' },
        buyer: { email: 'buyer@estatehub.demo', profile: { fullName: 'Aarav Reddy' } },
      } as never);

    const badRespond = await request(app)
      .post(`/api/buyer/offers/${OFFER_ID}/respond`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ action: 'ACCEPT' });
    expect(badRespond.status).toBe(400);

    // Accept valid COUNTERED offer
    vi.spyOn(prisma.purchaseOffer, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce({
        id: OFFER_ID,
        buyerId: BUYER_ID,
        sellerId: SELLER_ID,
        status: OfferStatus.COUNTERED,
        offerAmount: new Prisma.Decimal(8500000),
        counterAmount: new Prisma.Decimal(8800000),
        property: { title: 'Emerald Sky Residence' },
        buyer: { email: 'buyer@estatehub.demo', profile: { fullName: 'Aarav Reddy' } },
      } as never);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        purchaseOffer: {
          update: vi.fn().mockResolvedValue(
            buildMockOffer({
              status: OfferStatus.ACCEPTED,
              offerAmount: new Prisma.Decimal(8800000),
              counterAmount: new Prisma.Decimal(8800000),
            }),
          ),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-a' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-a' }) },
      };
      return callback(txMock);
    }) as never);

    const acceptRes = await request(app)
      .post(`/api/buyer/offers/${OFFER_ID}/respond`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ action: 'ACCEPT' });

    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('ACCEPTED');
    expect(acceptRes.body.data.offerAmount).toBe(8800000);
  });
});
