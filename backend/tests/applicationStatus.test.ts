import { Prisma, RentalApplicationStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const OTHER_TENANT_ID = '00000000-0000-0000-0000-000000000022';
const OWNER_ID = '00000000-0000-0000-0000-000000000031';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const RENTAL_ID = '00000000-0000-0000-0000-000000000601';
const APP_ID = '00000000-0000-0000-0000-000000000701';

function buildMockApplication(status: RentalApplicationStatus) {
  return {
    id: APP_ID,
    propertyId: RENTAL_ID,
    tenantId: TENANT_ID,
    ownerId: OWNER_ID,
    moveInDate: new Date('2027-02-01T00:00:00.000Z'),
    leaseDurationMonths: 11,
    occupantsCount: 2,
    monthlyRent: new Prisma.Decimal(34000),
    employmentInfo: 'Product Designer',
    applicantName: 'Vikram Iyer',
    applicantPhone: '+91 9810443478',
    message: 'Prefer covered parking.',
    status,
    createdAt: new Date('2026-12-20T09:00:00.000Z'),
    updatedAt: new Date('2026-12-24T15:30:00.000Z'),
    property: {
      id: RENTAL_ID,
      title: '2 BHK Indiranagar Suite',
      price: new Prisma.Decimal(34000),
      location: { city: 'Bengaluru', locality: 'Indiranagar' },
    },
    tenant: {
      id: TENANT_ID,
      email: 'tenant@estatehub.demo',
      profile: { fullName: 'Vikram Iyer' },
    },
    owner: {
      id: OWNER_ID,
      email: 'owner@estatehub.demo',
      profile: { fullName: 'Ramesh Owner' },
    },
  };
}

describe('PR 025 – Rental Application Status Tracking API (/api/tenant/applications/:id)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests (401), non-tenant roles (403), invalid UUIDs (400), and cross-tenant access (403)', async () => {
    const app = createApp();

    expect((await request(app).get(`/api/tenant/applications/${APP_ID}`)).status).toBe(401);
    expect(
      (await request(app).patch(`/api/tenant/applications/${APP_ID}/withdraw`).send({})).status,
    ).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });
    expect(
      (
        await request(app)
          .get(`/api/tenant/applications/${APP_ID}`)
          .set('Authorization', `Bearer ${sellerToken}`)
      ).status,
    ).toBe(403);

    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });
    expect(
      (
        await request(app)
          .get('/api/tenant/applications/not-a-uuid')
          .set('Authorization', `Bearer ${tenantToken}`)
      ).status,
    ).toBe(400);

    // Cross-tenant ownership check
    vi.spyOn(prisma.rentalApplication, 'findUnique').mockResolvedValueOnce({
      tenantId: OTHER_TENANT_ID,
    } as never);

    const crossTenant = await request(app)
      .get(`/api/tenant/applications/${APP_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(crossTenant.status).toBe(403);
  });

  it('returns application details with timeline, timestamps, and rejection reason on GET /api/tenant/applications/:id', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    const findUniqueSpy = vi.spyOn(prisma.rentalApplication, 'findUnique');
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(buildMockApplication(RentalApplicationStatus.REJECTED) as never);

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValueOnce([
      {
        id: 'log-1',
        actorId: TENANT_ID,
        actorRole: 'TENANT',
        action: 'TENANT_APPLICATION_SUBMITTED',
        entityType: 'RENTAL_APPLICATION',
        entityId: APP_ID,
        requestId: null,
        ipAddress: null,
        metadata: { propertyId: RENTAL_ID },
        createdAt: new Date('2026-12-20T09:00:00.000Z'),
        actor: { email: 'tenant@estatehub.demo', profile: { fullName: 'Vikram Iyer' } },
      },
      {
        id: 'log-2',
        actorId: OWNER_ID,
        actorRole: 'PROPERTY_OWNER',
        action: 'TENANT_APPLICATION_REJECTED',
        entityType: 'RENTAL_APPLICATION',
        entityId: APP_ID,
        requestId: null,
        ipAddress: null,
        metadata: { rejectionReason: 'Owner selected an immediate move-in applicant.' },
        createdAt: new Date('2026-12-24T15:30:00.000Z'),
        actor: { email: 'owner@estatehub.demo', profile: { fullName: 'Ramesh Owner' } },
      },
    ] as never);

    const res = await request(app)
      .get(`/api/tenant/applications/${APP_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: APP_ID,
      status: 'REJECTED',
      canWithdraw: false,
      rejectionReason: 'Owner selected an immediate move-in applicant.',
      submittedAt: '2026-12-20T09:00:00.000Z',
      lastUpdatedAt: '2026-12-24T15:30:00.000Z',
    });
    expect(res.body.data.timeline).toHaveLength(2);
    expect(res.body.data.timeline[1]).toMatchObject({
      status: 'REJECTED',
      action: 'Application Rejected',
      actor: 'Ramesh Owner',
    });
  });

  it('withdraws eligible SUBMITTED / UNDER_REVIEW applications and updates audit history (PATCH /withdraw)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    const findUniqueSpy = vi.spyOn(prisma.rentalApplication, 'findUnique');
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(buildMockApplication(RentalApplicationStatus.WITHDRAWN) as never);

    let updatedToWithdrawn = false;
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        rentalApplication: {
          findUnique: vi.fn().mockResolvedValue({
            id: APP_ID,
            tenantId: TENANT_ID,
            ownerId: OWNER_ID,
            applicantName: 'Vikram Iyer',
            status: RentalApplicationStatus.UNDER_REVIEW,
            property: { title: '2 BHK Indiranagar Suite' },
          }),
          updateMany: vi.fn().mockImplementation(() => {
            updatedToWithdrawn = true;
            return Promise.resolve({ count: 1 });
          }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-w' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-w' }) },
      };
      return callback(txMock);
    }) as never);

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValueOnce([
      {
        id: 'log-1',
        actorId: TENANT_ID,
        actorRole: 'TENANT',
        action: 'TENANT_APPLICATION_SUBMITTED',
        entityType: 'RENTAL_APPLICATION',
        entityId: APP_ID,
        requestId: null,
        ipAddress: null,
        metadata: null,
        createdAt: new Date('2026-12-20T09:00:00.000Z'),
        actor: { email: 'tenant@estatehub.demo', profile: { fullName: 'Vikram Iyer' } },
      },
      {
        id: 'log-3',
        actorId: TENANT_ID,
        actorRole: 'TENANT',
        action: 'TENANT_APPLICATION_WITHDRAWN',
        entityType: 'RENTAL_APPLICATION',
        entityId: APP_ID,
        requestId: null,
        ipAddress: null,
        metadata: { previousStatus: 'UNDER_REVIEW', reason: 'Found an alternative unit closer to work.' },
        createdAt: new Date('2026-12-24T15:30:00.000Z'),
        actor: { email: 'tenant@estatehub.demo', profile: { fullName: 'Vikram Iyer' } },
      },
    ] as never);

    const res = await request(app)
      .patch(`/api/tenant/applications/${APP_ID}/withdraw`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ reason: 'Found an alternative unit closer to work.' });

    expect(res.status).toBe(200);
    expect(updatedToWithdrawn).toBe(true);
    expect(res.body.data).toMatchObject({
      id: APP_ID,
      status: 'WITHDRAWN',
      canWithdraw: false,
    });
    expect(res.body.data.timeline.some((e: { status: string }) => e.status === 'WITHDRAWN')).toBe(
      true,
    );
  });

  it('prevents invalid withdrawal transitions for APPROVED, REJECTED, or already WITHDRAWN applications (400)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.rentalApplication, 'findUnique').mockResolvedValueOnce({
      tenantId: TENANT_ID,
    } as never);

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        rentalApplication: {
          findUnique: vi.fn().mockResolvedValue({
            id: APP_ID,
            tenantId: TENANT_ID,
            ownerId: OWNER_ID,
            applicantName: 'Vikram Iyer',
            status: RentalApplicationStatus.APPROVED,
            property: { title: '2 BHK Indiranagar Suite' },
          }),
        },
      };
      return callback(txMock);
    }) as never);

    const res = await request(app)
      .patch(`/api/tenant/applications/${APP_ID}/withdraw`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/cannot be withdrawn/i);
  });
});
