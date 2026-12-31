import {
  LeaseRenewalStatus,
  Prisma,
  RentalAgreementStatus,
} from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const OTHER_TENANT_ID = '00000000-0000-0000-0000-000000000022';
const OWNER_ID = '00000000-0000-0000-0000-000000000031';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const PROP_ID = '00000000-0000-0000-0000-000000000601';
const AGR_ID = '00000000-0000-0000-0000-000000000801';
const REN_ID = '00000000-0000-0000-0000-000000000991';

const FUTURE_END_DATE = new Date(Date.now() + 45 * 86_400_000);

function buildMockRenewal(status: LeaseRenewalStatus) {
  return {
    id: REN_ID,
    agreementId: AGR_ID,
    propertyId: PROP_ID,
    tenantId: TENANT_ID,
    ownerId: OWNER_ID,
    proposedDurationMonths: 11,
    proposedStartDate: new Date('2027-02-15T00:00:00.000Z'),
    proposedEndDate: new Date('2028-01-14T00:00:00.000Z'),
    message: 'Would like to continue for another 11 months.',
    ownerDecisionNote: status === LeaseRenewalStatus.REJECTED ? 'Owner renovating unit.' : null,
    status,
    createdAt: new Date('2026-12-31T04:00:00.000Z'),
    updatedAt: new Date('2026-12-31T04:05:00.000Z'),
    property: {
      id: PROP_ID,
      title: '2 BHK Indiranagar Residence',
      addressLine: '100 Feet Road, Indiranagar',
      location: { city: 'Bengaluru' },
    },
    agreement: {
      id: AGR_ID,
      startDate: new Date('2026-03-15T00:00:00.000Z'),
      endDate: FUTURE_END_DATE,
      monthlyRent: new Prisma.Decimal(38000),
      status: RentalAgreementStatus.ACTIVE,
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

describe('PR 029 – Lease Renewal Request API (/api/tenant/lease-renewals)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role checks (403), Zod validation (400), and tenant ownership (403)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/lease-renewals')).status).toBe(401);
    expect((await request(app).post('/api/tenant/lease-renewals').send({})).status).toBe(401);
    expect((await request(app).patch(`/api/tenant/lease-renewals/${REN_ID}/withdraw`).send({})).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });
    expect(
      (
        await request(app)
          .get('/api/tenant/lease-renewals')
          .set('Authorization', `Bearer ${sellerToken}`)
      ).status,
    ).toBe(403);

    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);

    const badPayload = await request(app)
      .post('/api/tenant/lease-renewals')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ agreementId: 'bad', proposedDurationMonths: 0 });
    expect(badPayload.status).toBe(400);

    // Cross-tenant GET /:id blocked
    vi.spyOn(prisma.leaseRenewalRequest, 'findUnique').mockResolvedValueOnce({
      tenantId: OTHER_TENANT_ID,
    } as never);
    expect(
      (
        await request(app)
          .get(`/api/tenant/lease-renewals/${REN_ID}`)
          .set('Authorization', `Bearer ${tenantToken}`)
      ).status,
    ).toBe(403);
  });

  it('rejects expired/ineligible leases (400) and duplicate pending renewal requests (409)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma.rentalAgreement, 'findUnique').mockResolvedValueOnce({
      id: AGR_ID,
      tenantId: TENANT_ID,
      ownerId: OWNER_ID,
      propertyId: PROP_ID,
      startDate: new Date('2025-01-01T00:00:00.000Z'),
      endDate: new Date('2025-12-31T00:00:00.000Z'),
      status: RentalAgreementStatus.EXPIRED,
      property: { title: 'Expired Unit' },
    } as never);

    const expiredRes = await request(app)
      .post('/api/tenant/lease-renewals')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ agreementId: AGR_ID, proposedDurationMonths: 11 });
    expect(expiredRes.status).toBe(400);

    // Active lease with duplicate PENDING renewal -> 409
    vi.spyOn(prisma.rentalAgreement, 'findUnique').mockResolvedValueOnce({
      id: AGR_ID,
      tenantId: TENANT_ID,
      ownerId: OWNER_ID,
      propertyId: PROP_ID,
      startDate: new Date('2026-03-15T00:00:00.000Z'),
      endDate: FUTURE_END_DATE,
      status: RentalAgreementStatus.ACTIVE,
      property: { title: '2 BHK Indiranagar Residence' },
    } as never);

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        leaseRenewalRequest: {
          findFirst: vi.fn().mockResolvedValue({ id: 'existing-pending' }),
        },
      };
      return callback(txMock);
    }) as never);

    const dupRes = await request(app)
      .post('/api/tenant/lease-renewals')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ agreementId: AGR_ID, proposedDurationMonths: 11 });
    expect(dupRes.status).toBe(409);
  });

  it('creates PENDING renewal routed to property owner without mutating existing lease (201) and lists/fetches details', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma.rentalAgreement, 'findUnique').mockResolvedValueOnce({
      id: AGR_ID,
      tenantId: TENANT_ID,
      ownerId: OWNER_ID,
      propertyId: PROP_ID,
      startDate: new Date('2026-03-15T00:00:00.000Z'),
      endDate: FUTURE_END_DATE,
      status: RentalAgreementStatus.ACTIVE,
      property: { title: '2 BHK Indiranagar Residence' },
    } as never);

    const agreementUpdateSpy = vi.spyOn(prisma.rentalAgreement, 'update');
    let capturedOwnerId: string | undefined;

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        leaseRenewalRequest: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockImplementation((args: { data: { ownerId: string } }) => {
            capturedOwnerId = args.data.ownerId;
            return Promise.resolve(buildMockRenewal(LeaseRenewalStatus.PENDING));
          }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-r' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-r' }) },
      };
      return callback(txMock);
    }) as never);

    const createRes = await request(app)
      .post('/api/tenant/lease-renewals')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        agreementId: AGR_ID,
        proposedDurationMonths: 11,
        message: 'Would like to continue for another 11 months.',
      });

    expect(createRes.status).toBe(201);
    expect(capturedOwnerId).toBe(OWNER_ID);
    expect(agreementUpdateSpy).not.toHaveBeenCalled();
    expect(createRes.body.data).toMatchObject({
      status: 'PENDING',
      ownerId: OWNER_ID,
      currentAgreementStatus: 'ACTIVE',
      proposedDurationMonths: 11,
    });

    vi.spyOn(prisma.leaseRenewalRequest, 'findMany').mockResolvedValueOnce([
      buildMockRenewal(LeaseRenewalStatus.PENDING),
    ] as never);
    const listRes = await request(app)
      .get('/api/tenant/lease-renewals')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.count).toBe(1);

    vi.spyOn(prisma.leaseRenewalRequest, 'findUnique')
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(buildMockRenewal(LeaseRenewalStatus.PENDING) as never);
    const detailRes = await request(app)
      .get(`/api/tenant/lease-renewals/${REN_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.id).toBe(REN_ID);
  });

  it('withdraws PENDING renewal request (200) and blocks withdrawal of APPROVED/REJECTED requests (400)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    const findUniqueSpy = vi.spyOn(prisma.leaseRenewalRequest, 'findUnique');
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(buildMockRenewal(LeaseRenewalStatus.WITHDRAWN) as never);

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        leaseRenewalRequest: {
          findUnique: vi.fn().mockResolvedValue({
            id: REN_ID,
            tenantId: TENANT_ID,
            ownerId: OWNER_ID,
            status: LeaseRenewalStatus.PENDING,
            property: { title: '2 BHK Indiranagar Residence' },
          }),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-w' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-w' }) },
      };
      return callback(txMock);
    }) as never);

    const withdrawRes = await request(app)
      .patch(`/api/tenant/lease-renewals/${REN_ID}/withdraw`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ reason: 'Relocating to another city.' });
    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.data.status).toBe('WITHDRAWN');

    // Non-pending cannot be withdrawn -> 400
    findUniqueSpy.mockResolvedValueOnce({ tenantId: TENANT_ID } as never);
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        leaseRenewalRequest: {
          findUnique: vi.fn().mockResolvedValue({
            id: REN_ID,
            tenantId: TENANT_ID,
            ownerId: OWNER_ID,
            status: LeaseRenewalStatus.APPROVED,
            property: { title: '2 BHK Indiranagar Residence' },
          }),
        },
      };
      return callback(txMock);
    }) as never);

    const invalidWithdraw = await request(app)
      .patch(`/api/tenant/lease-renewals/${REN_ID}/withdraw`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({});
    expect(invalidWithdraw.status).toBe(400);
  });
});
