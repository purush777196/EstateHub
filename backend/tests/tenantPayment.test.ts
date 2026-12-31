import { Prisma, RentalAgreementStatus, RentPaymentStatus } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { tenantPaymentService } from '../src/modules/tenant/tenantPayment.service.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const OTHER_TENANT_ID = '00000000-0000-0000-0000-000000000022';
const OWNER_ID = '00000000-0000-0000-0000-000000000031';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const PROP_ID = '00000000-0000-0000-0000-000000000601';
const AGR_ID = '00000000-0000-0000-0000-000000000801';
const PAY_ID = '00000000-0000-0000-0000-000000000901';

function buildMockPayment(status: RentPaymentStatus) {
  const verified = status === RentPaymentStatus.SUCCESSFUL;
  return {
    id: PAY_ID,
    agreementId: AGR_ID,
    tenantId: TENANT_ID,
    ownerId: OWNER_ID,
    propertyId: PROP_ID,
    amount: new Prisma.Decimal(38000),
    currency: 'INR',
    billingMonth: '2027-01',
    dueDate: new Date('2027-01-05T00:00:00.000Z'),
    paymentMethod: 'UPI',
    status,
    idempotencyKey: 'idem-jan-2027-001',
    transactionRef: 'EH-RZP-1700000001',
    razorpayOrderId: 'order_sandbox_12345',
    razorpayPaymentId: verified ? 'pay_sandbox_999' : null,
    receiptNumber: verified ? 'RCPT-EH-202701-001' : null,
    failureReason: status === RentPaymentStatus.FAILED ? 'Sandbox UPI declined' : null,
    paidAt: verified ? new Date('2027-01-04T10:15:00.000Z') : null,
    verifiedAt: verified ? new Date('2027-01-04T10:15:05.000Z') : null,
    createdAt: new Date('2027-01-04T10:14:00.000Z'),
    updatedAt: new Date('2027-01-04T10:15:05.000Z'),
    property: {
      id: PROP_ID,
      title: '2 BHK Indiranagar Residence',
      addressLine: '100 Feet Road, Indiranagar',
      location: { city: 'Bengaluru' },
    },
    agreement: {
      id: AGR_ID,
      monthlyRent: new Prisma.Decimal(38000),
      startDate: new Date('2026-02-01T00:00:00.000Z'),
      endDate: new Date('2027-12-31T00:00:00.000Z'),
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

describe('PR 027 – Rent Payment Initiation & Receipts API (/api/tenant/payments)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
  });

  it('enforces auth (401), role checks (403), and tenant ownership (403)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/payments')).status).toBe(401);
    expect((await request(app).post('/api/tenant/payments/initiate').send({})).status).toBe(401);
    expect((await request(app).get(`/api/tenant/payments/${PAY_ID}/receipt`)).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });
    expect(
      (
        await request(app)
          .get('/api/tenant/payments')
          .set('Authorization', `Bearer ${sellerToken}`)
      ).status,
    ).toBe(403);

    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });
    vi.spyOn(prisma.rentPayment, 'findUnique').mockResolvedValueOnce({
      tenantId: OTHER_TENANT_ID,
    } as never);
    expect(
      (
        await request(app)
          .get(`/api/tenant/payments/${PAY_ID}`)
          .set('Authorization', `Bearer ${tenantToken}`)
      ).status,
    ).toBe(403);
  });

  it('reports missing Razorpay sandbox dependencies (503) and blocks live Razorpay keys (400) without faking success', async () => {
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
      monthlyRent: new Prisma.Decimal(38000),
      status: RentalAgreementStatus.ACTIVE,
      property: { title: '2 BHK Indiranagar Residence' },
    } as never);
    vi.spyOn(prisma.rentPayment, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma.rentPayment, 'findFirst').mockResolvedValue(null);

    // Missing credentials -> 503 error without faking success
    const missingRes = await request(app)
      .post('/api/tenant/payments/initiate')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        agreementId: AGR_ID,
        billingMonth: '2027-01',
        paymentMethod: 'UPI',
        idempotencyKey: 'idem-missing-keys-001',
      });
    expect(missingRes.status).toBe(503);
    expect(missingRes.body.message).toMatch(/Razorpay sandbox dependency missing/i);

    // Live key rejected -> 400
    process.env.RAZORPAY_KEY_ID = 'rzp_live_123456';
    process.env.RAZORPAY_KEY_SECRET = 'secret123';
    const liveRes = await request(app)
      .post('/api/tenant/payments/initiate')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        agreementId: AGR_ID,
        billingMonth: '2027-01',
        paymentMethod: 'UPI',
        idempotencyKey: 'idem-live-key-001',
      });
    expect(liveRes.status).toBe(400);
    expect(liveRes.body.message).toMatch(/Live Razorpay keys are prohibited/i);
  });

  it('calculates payable rent server-side, creates Razorpay sandbox order (201), and prevents duplicate payments via idempotency', async () => {
    vi.spyOn(prisma.rentalAgreement, 'findUnique').mockResolvedValue({
      id: AGR_ID,
      tenantId: TENANT_ID,
      ownerId: OWNER_ID,
      propertyId: PROP_ID,
      monthlyRent: new Prisma.Decimal(38000),
      status: RentalAgreementStatus.ACTIVE,
      property: { title: '2 BHK Indiranagar Residence' },
    } as never);

    vi.spyOn(prisma.rentPayment, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.rentPayment, 'findFirst').mockResolvedValueOnce(null);

    let capturedAmountInPaise = 0;
    const mockGateway = {
      keyId: 'rzp_test_sandbox001',
      createOrder: vi.fn(async (payload: { amountInPaise: number }) => {
        capturedAmountInPaise = payload.amountInPaise;
        return { id: 'order_sandbox_abc' };
      }),
    };

    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        rentPayment: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue(buildMockPayment(RentPaymentStatus.PENDING)),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-p' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-p' }) },
      };
      return callback(txMock);
    }) as never);

    const initiated = await tenantPaymentService.initiateRentPayment(
      TENANT_ID,
      'TENANT',
      {
        agreementId: AGR_ID,
        billingMonth: '2027-01',
        paymentMethod: 'UPI',
        idempotencyKey: 'idem-jan-2027-001',
      },
      'req-1',
      mockGateway,
    );

    expect(initiated.reused).toBe(false);
    expect(capturedAmountInPaise).toBe(3800000);
    expect(initiated.razorpaySandbox).toMatchObject({
      mode: 'SANDBOX',
      keyId: 'rzp_test_sandbox001',
      orderId: 'order_sandbox_abc',
      amountInPaise: 3800000,
    });

    // Duplicate idempotency key returns existing record instead of charging twice
    vi.spyOn(prisma.rentPayment, 'findUnique').mockResolvedValueOnce(
      buildMockPayment(RentPaymentStatus.PENDING) as never,
    );
    const replayed = await tenantPaymentService.initiateRentPayment(
      TENANT_ID,
      'TENANT',
      {
        agreementId: AGR_ID,
        billingMonth: '2027-01',
        paymentMethod: 'UPI',
        idempotencyKey: 'idem-jan-2027-001',
      },
      'req-2',
      mockGateway,
    );
    expect(replayed.reused).toBe(true);
    expect(replayed.payment.id).toBe(PAY_ID);

    // Different idempotency key for same billing period is rejected (409)
    vi.spyOn(prisma.rentPayment, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.rentPayment, 'findFirst').mockResolvedValueOnce({
      id: PAY_ID,
      status: RentPaymentStatus.SUCCESSFUL,
    } as never);
    await expect(
      tenantPaymentService.initiateRentPayment(
        TENANT_ID,
        'TENANT',
        {
          agreementId: AGR_ID,
          billingMonth: '2027-01',
          paymentMethod: 'CARD',
          idempotencyKey: 'idem-different-002',
        },
        'req-3',
        mockGateway,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('issues receipts (JSON and PDF) only after verified payment success and blocks PENDING/FAILED receipts', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    const findUniqueSpy = vi.spyOn(prisma.rentPayment, 'findUnique');

    // PENDING -> receipt blocked (400)
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(buildMockPayment(RentPaymentStatus.PENDING) as never);
    const pendingRes = await request(app)
      .get(`/api/tenant/payments/${PAY_ID}/receipt`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(pendingRes.status).toBe(400);
    expect(pendingRes.body.message).toMatch(/verified payment success/i);

    // SUCCESSFUL -> JSON receipt (200)
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(buildMockPayment(RentPaymentStatus.SUCCESSFUL) as never);
    const jsonReceipt = await request(app)
      .get(`/api/tenant/payments/${PAY_ID}/receipt`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(jsonReceipt.status).toBe(200);
    expect(jsonReceipt.body.data).toMatchObject({
      receiptNumber: 'RCPT-EH-202701-001',
      transactionRef: 'EH-RZP-1700000001',
      amount: 38000,
      sandboxMode: true,
    });

    // SUCCESSFUL -> PDF receipt download (200)
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(buildMockPayment(RentPaymentStatus.SUCCESSFUL) as never);
    const pdfRes = await request(app)
      .get(`/api/tenant/payments/${PAY_ID}/receipt?format=pdf`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.toString('utf8')).toContain('%PDF-1.4');
  });
});
