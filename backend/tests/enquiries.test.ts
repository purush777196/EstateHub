import { EnquiryStatus, Prisma, PropertyListingType } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const OTHER_BUYER_ID = '00000000-0000-0000-0000-000000000099';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const AGENT_ID = '00000000-0000-0000-0000-000000000003';
const PROPERTY_ID = '00000000-0000-0000-0000-000000000101';
const ENQUIRY_ID = '00000000-0000-0000-0000-000000000201';

describe('PR 007 – Buyer Property Enquiry Management API (/api/buyer/enquiries)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-buyer roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/buyer/enquiries')).status).toBe(401);
    expect((await request(app).post('/api/buyer/enquiries').send({})).status).toBe(401);
    expect((await request(app).get(`/api/buyer/enquiries/${ENQUIRY_ID}`)).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/buyer/enquiries')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('validates POST /api/buyer/enquiries payload with Zod (400)', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);

    const res = await request(app)
      .post('/api/buyer/enquiries')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        propertyId: 'bad-id',
        subject: 'Hi',
        message: 'Short',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('routes enquiry to assigned agent when present, or property seller when no agent is assigned', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: PROPERTY_ID,
      title: 'Emerald Sky Residence',
      ownerId: SELLER_ID,
      agentId: AGENT_ID,
    } as never);

    let capturedRecipientId: string | undefined;
    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        propertyEnquiry: {
          create: vi.fn().mockImplementation((args: { data: { recipientId: string } }) => {
            capturedRecipientId = args.data.recipientId;
            return Promise.resolve({
              id: ENQUIRY_ID,
              propertyId: PROPERTY_ID,
              buyerId: BUYER_ID,
              recipientId: AGENT_ID,
              subject: 'Site visit availability',
              message: 'Can I schedule a site visit this Saturday morning?',
              status: EnquiryStatus.PENDING,
              createdAt: new Date('2026-12-30T10:00:00Z'),
              updatedAt: new Date('2026-12-30T10:00:00Z'),
              property: {
                id: PROPERTY_ID,
                title: 'Emerald Sky Residence',
                price: new Prisma.Decimal(8500000),
                listingType: PropertyListingType.SALE,
                location: { city: 'Vijayawada', locality: 'Benz Circle' },
                images: [{ url: '/images/property-fallback.svg' }],
              },
              buyer: {
                id: BUYER_ID,
                email: 'buyer@estatehub.demo',
                profile: { fullName: 'Aarav Reddy' },
              },
              recipient: {
                id: AGENT_ID,
                email: 'agent@estatehub.demo',
                role: 'AGENT',
                profile: { fullName: 'Vikram Agent' },
              },
              responses: [],
            });
          }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-1' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) },
      };
      return callback(txMock);
    }) as never);

    const res = await request(app)
      .post('/api/buyer/enquiries')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        propertyId: PROPERTY_ID,
        subject: 'Site visit availability',
        message: 'Can I schedule a site visit this Saturday morning?',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(capturedRecipientId).toBe(AGENT_ID);
    expect(res.body.data.recipientRole).toBe('AGENT');
    expect(res.body.data.status).toBe('PENDING');

    // Fallback to seller when agentId is null
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: PROPERTY_ID,
      title: 'Emerald Sky Residence',
      ownerId: SELLER_ID,
      agentId: null,
    } as never);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        propertyEnquiry: {
          create: vi.fn().mockImplementation((args: { data: { recipientId: string } }) => {
            capturedRecipientId = args.data.recipientId;
            return Promise.resolve({
              id: ENQUIRY_ID,
              propertyId: PROPERTY_ID,
              buyerId: BUYER_ID,
              recipientId: SELLER_ID,
              subject: 'Price negotiation',
              message: 'Is the asking price negotiable for a full cash payment?',
              status: EnquiryStatus.PENDING,
              createdAt: new Date('2026-12-30T10:00:00Z'),
              updatedAt: new Date('2026-12-30T10:00:00Z'),
              property: {
                id: PROPERTY_ID,
                title: 'Emerald Sky Residence',
                price: new Prisma.Decimal(8500000),
                listingType: PropertyListingType.SALE,
                location: { city: 'Vijayawada', locality: 'Benz Circle' },
                images: [{ url: '/images/property-fallback.svg' }],
              },
              buyer: {
                id: BUYER_ID,
                email: 'buyer@estatehub.demo',
                profile: { fullName: 'Aarav Reddy' },
              },
              recipient: {
                id: SELLER_ID,
                email: 'seller@estatehub.demo',
                role: 'SELLER',
                profile: { fullName: 'Kiran Seller' },
              },
              responses: [],
            });
          }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-2' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-2' }) },
      };
      return callback(txMock);
    }) as never);

    const sellerRes = await request(app)
      .post('/api/buyer/enquiries')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        propertyId: PROPERTY_ID,
        subject: 'Price negotiation',
        message: 'Is the asking price negotiable for a full cash payment?',
      });

    expect(sellerRes.status).toBe(201);
    expect(capturedRecipientId).toBe(SELLER_ID);
    expect(sellerRes.body.data.recipientRole).toBe('SELLER');
  });

  it('lists buyer enquiries with search/status filter and enforces ownership on GET /api/buyer/enquiries/:id', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);
    const findManySpy = vi.spyOn(prisma.propertyEnquiry, 'findMany').mockResolvedValueOnce([]);

    const listRes = await request(app)
      .get('/api/buyer/enquiries?q=floor&status=RESPONDED')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(listRes.status).toBe(200);
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          buyerId: BUYER_ID,
          status: EnquiryStatus.RESPONDED,
        }),
      }),
    );

    // Ownership block on another buyer's enquiry
    vi.spyOn(prisma.propertyEnquiry, 'findUnique').mockResolvedValueOnce({
      buyerId: OTHER_BUYER_ID,
    } as never);

    const forbiddenDetail = await request(app)
      .get(`/api/buyer/enquiries/${ENQUIRY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(forbiddenDetail.status).toBe(403);

    // Owned enquiry returns details & response history
    vi.spyOn(prisma.propertyEnquiry, 'findUnique')
      .mockResolvedValueOnce({ buyerId: BUYER_ID } as never)
      .mockResolvedValueOnce({
        id: ENQUIRY_ID,
        propertyId: PROPERTY_ID,
        buyerId: BUYER_ID,
        recipientId: AGENT_ID,
        subject: 'Floor plan request',
        message: 'Could you please send the detailed floor plan PDF?',
        status: EnquiryStatus.RESPONDED,
        createdAt: new Date('2026-12-30T10:00:00Z'),
        updatedAt: new Date('2026-12-30T11:00:00Z'),
        property: {
          id: PROPERTY_ID,
          title: 'Emerald Sky Residence',
          price: new Prisma.Decimal(8500000),
          listingType: PropertyListingType.SALE,
          location: { city: 'Vijayawada', locality: 'Benz Circle' },
          images: [{ url: '/images/property-fallback.svg' }],
        },
        buyer: {
          id: BUYER_ID,
          email: 'buyer@estatehub.demo',
          profile: { fullName: 'Aarav Reddy' },
        },
        recipient: {
          id: AGENT_ID,
          email: 'agent@estatehub.demo',
          role: 'AGENT',
          profile: { fullName: 'Vikram Agent' },
        },
        responses: [
          {
            id: 'rep-1',
            senderId: AGENT_ID,
            message: 'Shared the floor plan and parking layout.',
            createdAt: new Date('2026-12-30T11:00:00Z'),
            sender: {
              id: AGENT_ID,
              email: 'agent@estatehub.demo',
              role: 'AGENT',
              profile: { fullName: 'Vikram Agent' },
            },
          },
        ],
      } as never);

    const detailRes = await request(app)
      .get(`/api/buyer/enquiries/${ENQUIRY_ID}`)
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.status).toBe('RESPONDED');
    expect(detailRes.body.data.responses).toHaveLength(1);
    expect(detailRes.body.data.responses[0].message).toContain('floor plan');
  });
});
