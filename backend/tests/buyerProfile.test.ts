import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';

describe('PR 001 – Buyer Profile & Preferences API', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests to GET and PUT /api/buyer/profile with 401', async () => {
    const app = createApp();
    const getRes = await request(app).get('/api/buyer/profile');
    expect(getRes.status).toBe(401);

    const putRes = await request(app).put('/api/buyer/profile').send({});
    expect(putRes.status).toBe(401);
  });

  it('rejects non-buyer roles with 403', async () => {
    const app = createApp();
    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const res = await request(app)
      .get('/api/buyer/profile')
      .set('Authorization', `Bearer ${sellerToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('returns buyer profile and preferences on GET /api/buyer/profile', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'aarav.buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: BUYER_ID,
      email: 'aarav.buyer@estatehub.demo',
      phone: '+91 98480 12345',
      role: 'BUYER',
      profile: {
        fullName: 'Aarav Reddy',
        city: 'Vijayawada',
        address: '14-2-45, Benz Circle',
        preferredPropertyType: 'APARTMENT',
        preferredLocation: 'Vijayawada',
        budgetMin: new Prisma.Decimal(4500000),
        budgetMax: new Prisma.Decimal(15000000),
        preferredBedrooms: 3,
        preferredFurnishing: 'SEMI_FURNISHED',
      },
    } as never);

    const res = await request(app)
      .get('/api/buyer/profile')
      .set('Authorization', `Bearer ${buyerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      userId: BUYER_ID,
      fullName: 'Aarav Reddy',
      city: 'Vijayawada',
      preferredPropertyType: 'APARTMENT',
      budgetMin: 4500000,
      budgetMax: 15000000,
      preferredBedrooms: 3,
      preferredFurnishing: 'SEMI_FURNISHED',
    });
  });

  it('validates PUT /api/buyer/profile payload with Zod and rejects budgetMax < budgetMin', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'aarav.buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);

    const res = await request(app)
      .put('/api/buyer/profile')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        fullName: 'A',
        phone: 'bad',
        city: 'V',
        address: 'No',
        preferredPropertyType: 'VILLA',
        preferredLocation: 'Hyderabad',
        budgetMin: 12000000,
        budgetMax: 5000000,
        preferredBedrooms: 3,
        preferredFurnishing: 'FURNISHED',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
    expect(res.body.errors.length).toBeGreaterThanOrEqual(4);
  });

  it('persists updated buyer profile and preferences on PUT /api/buyer/profile', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'aarav.buyer@estatehub.demo',
      role: 'BUYER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: BUYER_ID } as never);

    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        user: {
          update: vi.fn().mockResolvedValue({
            id: BUYER_ID,
            email: 'aarav.buyer@estatehub.demo',
            phone: '+91 98480 77777',
          }),
        },
        userProfile: {
          upsert: vi.fn().mockResolvedValue({
            id: 'prof-001',
            userId: BUYER_ID,
            fullName: 'Aarav Reddy Updated',
            city: 'Hyderabad',
            address: 'Road No 10, Jubilee Hills',
            preferredPropertyType: 'OFFICE',
            preferredLocation: 'Hyderabad',
            budgetMin: new Prisma.Decimal(8000000),
            budgetMax: new Prisma.Decimal(25000000),
            preferredBedrooms: 4,
            preferredFurnishing: 'FURNISHED',
          }),
        },
        auditLog: {
          create: vi.fn().mockResolvedValue({ id: 'aud-1' }),
        },
      };
      return callback(txMock);
    }) as never);

    const res = await request(app)
      .put('/api/buyer/profile')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        fullName: 'Aarav Reddy Updated',
        phone: '+91 98480 77777',
        city: 'Hyderabad',
        address: 'Road No 10, Jubilee Hills',
        preferredPropertyType: 'OFFICE_SPACE',
        preferredLocation: 'Hyderabad',
        budgetMin: 8000000,
        budgetMax: 25000000,
        preferredBedrooms: 4,
        preferredFurnishing: 'FURNISHED',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      fullName: 'Aarav Reddy Updated',
      phone: '+91 98480 77777',
      city: 'Hyderabad',
      preferredPropertyType: 'OFFICE',
      budgetMax: 25000000,
      preferredBedrooms: 4,
      preferredFurnishing: 'FURNISHED',
    });
  });
});
