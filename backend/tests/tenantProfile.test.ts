import { Prisma } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';

describe('PR 021 – Tenant Profile Management API (/api/tenant/profile)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-tenant roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/profile')).status).toBe(401);
    expect((await request(app).put('/api/tenant/profile').send({})).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/tenant/profile')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('returns tenant profile with occupation, employment details, move-in date, and completion percentage on GET', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'sneha.tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: TENANT_ID,
      email: 'sneha.tenant@estatehub.demo',
      phone: '+91 98490 55443',
      role: 'TENANT',
      profile: {
        fullName: 'Sneha Nair',
        city: 'Bengaluru',
        address: '27th Main, HSR Layout',
        companyName: 'FinStack Technologies',
        bio: JSON.stringify({
          occupation: 'Product Designer',
          employmentDetails: 'FinStack Technologies • Full-time',
          expectedMoveInDate: '2027-02-01',
        }),
        preferredPropertyType: 'APARTMENT',
        preferredLocation: 'Indiranagar, Bengaluru',
        budgetMin: new Prisma.Decimal(22000),
        budgetMax: new Prisma.Decimal(45000),
        preferredFurnishing: 'SEMI_FURNISHED',
      },
    } as never);

    const res = await request(app)
      .get('/api/tenant/profile')
      .set('Authorization', `Bearer ${tenantToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      userId: TENANT_ID,
      fullName: 'Sneha Nair',
      occupation: 'Product Designer',
      employmentDetails: 'FinStack Technologies • Full-time',
      preferredLocation: 'Indiranagar, Bengaluru',
      budgetMin: 22000,
      budgetMax: 45000,
      expectedMoveInDate: '2027-02-01',
      completionPercent: 100,
    });
  });

  it('validates PUT /api/tenant/profile with Zod and rejects budgetMax < budgetMin (400)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'sneha.tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);

    const res = await request(app)
      .put('/api/tenant/profile')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        fullName: 'A',
        phone: '12',
        city: 'B',
        address: 'No',
        occupation: '',
        employmentDetails: '',
        preferredLocation: '',
        budgetMin: 50000,
        budgetMax: 20000,
        preferredPropertyType: 'APARTMENT',
        preferredFurnishing: 'FURNISHED',
        expectedMoveInDate: 'bad-date',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
    expect(res.body.errors.length).toBeGreaterThanOrEqual(5);
  });

  it('persists updated tenant profile on PUT /api/tenant/profile', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'sneha.tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        user: {
          update: vi.fn().mockResolvedValue({
            id: TENANT_ID,
            email: 'sneha.tenant@estatehub.demo',
            phone: '+91 99001 11223',
          }),
        },
        userProfile: {
          upsert: vi.fn().mockResolvedValue({
            id: 'prof-tenant-1',
            userId: TENANT_ID,
            fullName: 'Sneha Nair Updated',
            city: 'Hyderabad',
            address: 'Road 45, Jubilee Hills',
            preferredPropertyType: 'OFFICE',
            preferredLocation: 'Gachibowli, Hyderabad',
            budgetMin: new Prisma.Decimal(30000),
            budgetMax: new Prisma.Decimal(60000),
            preferredFurnishing: 'FURNISHED',
          }),
        },
        auditLog: {
          create: vi.fn().mockResolvedValue({ id: 'aud-t-1' }),
        },
      };
      return callback(txMock);
    }) as never);

    const res = await request(app)
      .put('/api/tenant/profile')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        fullName: 'Sneha Nair Updated',
        phone: '+91 99001 11223',
        city: 'Hyderabad',
        address: 'Road 45, Jubilee Hills',
        occupation: 'Engineering Manager',
        employmentDetails: 'CloudScale India • Full-time',
        preferredLocation: 'Gachibowli, Hyderabad',
        budgetMin: 30000,
        budgetMax: 60000,
        preferredPropertyType: 'OFFICE_SPACE',
        preferredFurnishing: 'FURNISHED',
        expectedMoveInDate: '2027-03-01',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      fullName: 'Sneha Nair Updated',
      occupation: 'Engineering Manager',
      employmentDetails: 'CloudScale India • Full-time',
      preferredLocation: 'Gachibowli, Hyderabad',
      budgetMax: 60000,
      expectedMoveInDate: '2027-03-01',
      completionPercent: 100,
    });
  });
});
