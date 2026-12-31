import {
  Prisma,
  PropertyListingType,
  PropertyStatus,
  RentalApplicationStatus,
} from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const OWNER_ID = '00000000-0000-0000-0000-000000000031';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const RENTAL_ID = '00000000-0000-0000-0000-000000000601';
const APP_ID = '00000000-0000-0000-0000-000000000701';

const FUTURE_MOVE_IN = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);

describe('PR 024 – Rental Application Submission API (/api/tenant/applications)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-tenant roles with 403', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/applications')).status).toBe(401);
    expect((await request(app).post('/api/tenant/applications').send({})).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });

    const forbidden = await request(app)
      .get('/api/tenant/applications')
      .set('Authorization', `Bearer ${sellerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('validates rental application fields with Zod and rejects ineligible properties (400)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);

    const badPayload = await request(app)
      .post('/api/tenant/applications')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        propertyId: 'bad-id',
        applicantName: 'A',
        applicantPhone: '12',
        employmentInfo: '',
        moveInDate: '2020-01-01',
        leaseDurationMonths: 0,
        occupantsCount: 0,
      });

    expect(badPayload.status).toBe(400);
    expect(badPayload.body.message).toBe('Validation failed');

    // Reject SALE property
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValueOnce({
      id: RENTAL_ID,
      title: 'Sale Property',
      price: new Prisma.Decimal(9000000),
      listingType: PropertyListingType.SALE,
      status: PropertyStatus.PUBLISHED,
      ownerId: OWNER_ID,
    } as never);

    const saleRes = await request(app)
      .post('/api/tenant/applications')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        propertyId: RENTAL_ID,
        applicantName: 'Sneha Nair',
        applicantPhone: '+91 98490 55443',
        employmentInfo: 'Product Designer',
        moveInDate: FUTURE_MOVE_IN,
        leaseDurationMonths: 11,
        occupantsCount: 2,
      });
    expect(saleRes.status).toBe(400);
  });

  it('prevents duplicate active applications atomically (409) and submits valid application as SUBMITTED (201)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma.property, 'findFirst').mockResolvedValue({
      id: RENTAL_ID,
      title: '2 BHK Indiranagar Suite',
      price: new Prisma.Decimal(34000),
      listingType: PropertyListingType.RENT,
      status: PropertyStatus.PUBLISHED,
      ownerId: OWNER_ID,
    } as never);

    // Atomic duplicate check inside transaction
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        rentalApplication: {
          findFirst: vi.fn().mockResolvedValue({ id: 'existing-app' }),
        },
      };
      return callback(txMock);
    }) as never);

    const dupRes = await request(app)
      .post('/api/tenant/applications')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        propertyId: RENTAL_ID,
        applicantName: 'Sneha Nair',
        applicantPhone: '+91 98490 55443',
        employmentInfo: 'Product Designer',
        moveInDate: FUTURE_MOVE_IN,
        leaseDurationMonths: 11,
        occupantsCount: 2,
      });
    expect(dupRes.status).toBe(409);

    // Valid submission -> 201 SUBMITTED linked to property ownerId
    let capturedOwnerId: string | undefined;
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        rentalApplication: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockImplementation((args: { data: { ownerId: string } }) => {
            capturedOwnerId = args.data.ownerId;
            return Promise.resolve({
              id: APP_ID,
              propertyId: RENTAL_ID,
              tenantId: TENANT_ID,
              ownerId: OWNER_ID,
              moveInDate: new Date(`${FUTURE_MOVE_IN}T00:00:00.000Z`),
              leaseDurationMonths: 11,
              occupantsCount: 2,
              monthlyRent: new Prisma.Decimal(34000),
              employmentInfo: 'Product Designer',
              applicantName: 'Sneha Nair',
              applicantPhone: '+91 98490 55443',
              message: 'Non-smoker family',
              status: RentalApplicationStatus.SUBMITTED,
              createdAt: new Date('2026-12-31T03:30:00Z'),
              updatedAt: new Date('2026-12-31T03:30:00Z'),
              property: {
                id: RENTAL_ID,
                title: '2 BHK Indiranagar Suite',
                price: new Prisma.Decimal(34000),
                location: { city: 'Bengaluru', locality: 'Indiranagar' },
              },
              tenant: {
                id: TENANT_ID,
                email: 'tenant@estatehub.demo',
                profile: { fullName: 'Sneha Nair' },
              },
              owner: {
                id: OWNER_ID,
                email: 'owner@estatehub.demo',
                profile: { fullName: 'Ramesh Owner' },
              },
            });
          }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-1' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) },
      };
      return callback(txMock);
    }) as never);

    const createRes = await request(app)
      .post('/api/tenant/applications')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        propertyId: RENTAL_ID,
        applicantName: 'Sneha Nair',
        applicantPhone: '+91 98490 55443',
        employmentInfo: 'Product Designer',
        moveInDate: FUTURE_MOVE_IN,
        leaseDurationMonths: 11,
        occupantsCount: 2,
        message: 'Non-smoker family',
      });

    expect(createRes.status).toBe(201);
    expect(capturedOwnerId).toBe(OWNER_ID);
    expect(createRes.body.data.status).toBe('SUBMITTED');
    expect(createRes.body.data.ownerName).toBe('Ramesh Owner');
  });

  it('lists authenticated tenant applications on GET /api/tenant/applications', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    const findManySpy = vi.spyOn(prisma.rentalApplication, 'findMany').mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/api/tenant/applications')
      .set('Authorization', `Bearer ${tenantToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ items: [], count: 0 });
    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: TENANT_ID },
      }),
    );
  });
});
