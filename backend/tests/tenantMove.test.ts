import {
  DepositRefundStatus,
  InspectionStatus,
  MoveRequestType,
  MoveStatus,
  Prisma,
  RentalAgreementStatus,
} from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const OWNER_ID = '00000000-0000-0000-0000-000000000031';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const PROP_ID = '00000000-0000-0000-0000-000000000601';
const AGR_ID = '00000000-0000-0000-0000-000000000801';
const MOVE_IN_ID = '00000000-0000-0000-0000-000000001001';
const MOVE_OUT_ID = '00000000-0000-0000-0000-000000001002';

const FUTURE_MOVE_OUT = new Date(Date.now() + 20 * 86_400_000)
  .toISOString()
  .slice(0, 10);

function buildMockMoveRecord(type: MoveRequestType, status: MoveStatus) {
  const isMoveOut = type === MoveRequestType.MOVE_OUT;
  return {
    id: isMoveOut ? MOVE_OUT_ID : MOVE_IN_ID,
    agreementId: AGR_ID,
    propertyId: PROP_ID,
    tenantId: TENANT_ID,
    ownerId: OWNER_ID,
    moveType: type,
    moveDate: new Date(isMoveOut ? `${FUTURE_MOVE_OUT}T00:00:00.000Z` : '2026-03-15T00:00:00.000Z'),
    keyHandoverConfirmed: !isMoveOut,
    electricityMeterReading: new Prisma.Decimal(1420.5),
    waterMeterReading: new Prisma.Decimal(312.25),
    checklistItems: isMoveOut
      ? null
      : [{ id: 'chk-1', label: 'Electrical MCB', category: 'CONDITION', checked: true }],
    reason: isMoveOut ? 'Job relocation to another city.' : null,
    notes: isMoveOut ? null : 'All rooms inspected cleanly.',
    inspectionStatus: isMoveOut ? InspectionStatus.PENDING : InspectionStatus.PASSED,
    ownerConfirmed: !isMoveOut,
    ownerConfirmedAt: !isMoveOut ? new Date('2026-03-15T10:00:00.000Z') : null,
    depositAmount: new Prisma.Decimal(114000),
    refundStatus: isMoveOut
      ? DepositRefundStatus.PENDING_SETTLEMENT
      : DepositRefundStatus.HELD_IN_ESCROW,
    refundAmount: null,
    refundReference: null,
    status,
    createdAt: new Date('2026-12-31T04:00:00.000Z'),
    updatedAt: new Date('2026-12-31T04:00:00.000Z'),
    property: {
      id: PROP_ID,
      title: '2 BHK Indiranagar Residence',
      addressLine: '100 Feet Road, Indiranagar',
      location: { city: 'Bengaluru' },
    },
    agreement: {
      id: AGR_ID,
      startDate: new Date('2026-02-01T00:00:00.000Z'),
      endDate: new Date('2027-12-31T00:00:00.000Z'),
      securityDeposit: new Prisma.Decimal(114000),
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

describe('PR 030 – Move-in and Move-out Management API (/api/tenant/move-*)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces authentication (401), role checks (403), and Zod validation (400)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/move-management')).status).toBe(401);
    expect((await request(app).post('/api/tenant/move-in').send({})).status).toBe(401);
    expect((await request(app).post('/api/tenant/move-out').send({})).status).toBe(401);
    expect((await request(app).get('/api/tenant/move-history')).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });
    expect(
      (
        await request(app)
          .get('/api/tenant/move-management')
          .set('Authorization', `Bearer ${sellerToken}`)
      ).status,
    ).toBe(403);

    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);

    // Missing keyHandoverConfirmed -> 400
    const badMoveIn = await request(app)
      .post('/api/tenant/move-in')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        agreementId: AGR_ID,
        moveInDate: '2026-03-15',
        keyHandoverConfirmed: false,
        electricityMeterReading: 1200,
        waterMeterReading: 250,
        checklistItems: [
          { id: '1', label: 'Keys handed over', category: 'MOVE_IN', checked: true },
        ],
      });
    expect(badMoveIn.status).toBe(400);
  });

  it('validates tenancy eligibility & move dates, records move-in checklist & readings (201), and prevents past move-out dates (400)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma.rentalAgreement, 'findUnique').mockResolvedValue({
      id: AGR_ID,
      tenantId: TENANT_ID,
      ownerId: OWNER_ID,
      propertyId: PROP_ID,
      startDate: new Date('2026-02-01T00:00:00.000Z'),
      endDate: new Date('2027-12-31T00:00:00.000Z'),
      securityDeposit: new Prisma.Decimal(114000),
      status: RentalAgreementStatus.ACTIVE,
      property: { title: '2 BHK Indiranagar Residence' },
    } as never);

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        tenancyMoveRecord: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi
            .fn()
            .mockResolvedValue(
              buildMockMoveRecord(MoveRequestType.MOVE_IN, MoveStatus.COMPLETED),
            ),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-mi' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-mi' }) },
      };
      return callback(txMock);
    }) as never);

    const moveInRes = await request(app)
      .post('/api/tenant/move-in')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        agreementId: AGR_ID,
        moveInDate: '2026-03-15',
        keyHandoverConfirmed: true,
        electricityMeterReading: 1420.5,
        waterMeterReading: 312.25,
        checklistItems: [
          { id: 'chk-1', label: 'Electrical MCB', category: 'CONDITION', checked: true },
        ],
        notes: 'All rooms inspected cleanly.',
      });

    expect(moveInRes.status).toBe(201);
    expect(moveInRes.body.data).toMatchObject({
      moveType: 'MOVE_IN',
      keyHandoverConfirmed: true,
      electricityMeterReading: 1420.5,
      waterMeterReading: 312.25,
      status: 'COMPLETED',
    });

    // Reject past move-out date (400)
    const pastMoveOut = await request(app)
      .post('/api/tenant/move-out')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        agreementId: AGR_ID,
        preferredMoveOutDate: '2020-01-01',
        reason: 'Relocating to another city.',
      });
    expect(pastMoveOut.status).toBe(400);
    expect(pastMoveOut.body.message).toMatch(/cannot be in the past/i);
  });

  it('prevents duplicate active move-out requests (409), keeps move-out pending owner confirmation (201), and returns overview & history', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma.rentalAgreement, 'findUnique').mockResolvedValue({
      id: AGR_ID,
      tenantId: TENANT_ID,
      ownerId: OWNER_ID,
      propertyId: PROP_ID,
      startDate: new Date('2026-02-01T00:00:00.000Z'),
      endDate: new Date('2027-12-31T00:00:00.000Z'),
      securityDeposit: new Prisma.Decimal(114000),
      status: RentalAgreementStatus.ACTIVE,
      property: { title: '2 BHK Indiranagar Residence' },
    } as never);

    // Duplicate active move-out -> 409
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        tenancyMoveRecord: {
          findFirst: vi.fn().mockResolvedValue({ id: MOVE_OUT_ID }),
        },
      };
      return callback(txMock);
    }) as never);

    const dupOut = await request(app)
      .post('/api/tenant/move-out')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        agreementId: AGR_ID,
        preferredMoveOutDate: FUTURE_MOVE_OUT,
        reason: 'Job relocation to another city.',
      });
    expect(dupOut.status).toBe(409);

    // Valid move-out -> INSPECTION_PENDING & ownerConfirmed: false
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        tenancyMoveRecord: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi
            .fn()
            .mockResolvedValue(
              buildMockMoveRecord(MoveRequestType.MOVE_OUT, MoveStatus.INSPECTION_PENDING),
            ),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-mo' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-mo' }) },
      };
      return callback(txMock);
    }) as never);

    const moveOutRes = await request(app)
      .post('/api/tenant/move-out')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        agreementId: AGR_ID,
        preferredMoveOutDate: FUTURE_MOVE_OUT,
        reason: 'Job relocation to another city.',
      });
    expect(moveOutRes.status).toBe(201);
    expect(moveOutRes.body.data).toMatchObject({
      moveType: 'MOVE_OUT',
      status: 'INSPECTION_PENDING',
      inspectionStatus: 'PENDING',
      ownerConfirmed: false,
      refundStatus: 'PENDING_SETTLEMENT',
    });

    // GET /move-management & GET /move-history
    vi.spyOn(prisma.rentalAgreement, 'findMany').mockResolvedValueOnce([
      {
        id: AGR_ID,
        propertyId: PROP_ID,
        ownerId: OWNER_ID,
        startDate: new Date('2026-02-01T00:00:00.000Z'),
        endDate: new Date('2027-12-31T00:00:00.000Z'),
        securityDeposit: new Prisma.Decimal(114000),
        status: RentalAgreementStatus.ACTIVE,
        property: {
          id: PROP_ID,
          title: '2 BHK Indiranagar Residence',
          addressLine: '100 Feet Road, Indiranagar',
        },
        owner: {
          email: 'owner@estatehub.demo',
          profile: { fullName: 'Ramesh Owner' },
        },
      },
    ] as never);
    vi.spyOn(prisma.tenancyMoveRecord, 'findMany')
      .mockResolvedValueOnce([
        buildMockMoveRecord(MoveRequestType.MOVE_OUT, MoveStatus.INSPECTION_PENDING),
      ] as never)
      .mockResolvedValueOnce([
        buildMockMoveRecord(MoveRequestType.MOVE_OUT, MoveStatus.INSPECTION_PENDING),
        buildMockMoveRecord(MoveRequestType.MOVE_IN, MoveStatus.COMPLETED),
      ] as never);
    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      {
        id: 'log-mo-1',
        entityId: MOVE_OUT_ID,
        action: 'TENANT_MOVE_OUT_REQUESTED',
        createdAt: new Date('2026-12-31T04:00:00.000Z'),
        metadata: { preferredMoveOutDate: FUTURE_MOVE_OUT },
      },
    ] as never);

    const overviewRes = await request(app)
      .get('/api/tenant/move-management')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.refundSummary).toMatchObject({
      securityDeposit: 114000,
      refundStatus: 'PENDING_SETTLEMENT',
      ownerConfirmed: false,
    });

    const historyRes = await request(app)
      .get('/api/tenant/move-history')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.count).toBe(2);
    expect(historyRes.body.data.activities).toHaveLength(1);
  });
});
