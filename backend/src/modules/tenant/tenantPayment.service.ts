import {
  NotificationType,
  Prisma,
  RentalAgreementStatus,
  RentPaymentStatus,
  type UserRole,
} from '@prisma/client';
import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

const ELIGIBLE_AGREEMENT_STATUSES: RentalAgreementStatus[] = [
  RentalAgreementStatus.ACTIVE,
  RentalAgreementStatus.EXPIRING_SOON,
  RentalAgreementStatus.RENEWAL_REQUESTED,
];

const PAYMENT_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      addressLine: true,
      location: { select: { city: true } },
    },
  },
  agreement: {
    select: {
      id: true,
      monthlyRent: true,
      startDate: true,
      endDate: true,
      status: true,
    },
  },
  tenant: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
  owner: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
} satisfies Prisma.RentPaymentInclude;

type PaymentWithRelations = Prisma.RentPaymentGetPayload<{
  include: typeof PAYMENT_INCLUDE;
}>;

export interface InitiateRentPaymentInput {
  agreementId: string;
  billingMonth: string;
  paymentMethod: 'UPI' | 'CARD' | 'NETBANKING';
  idempotencyKey: string;
}

export interface SandboxOrderGateway {
  keyId: string;
  createOrder: (payload: {
    amountInPaise: number;
    currency: 'INR';
    receipt: string;
    notes: Record<string, string>;
  }) => Promise<{ id: string }>;
}

function getBillingDueDate(billingMonth: string): Date {
  return new Date(`${billingMonth}-05T00:00:00.000Z`);
}

function getCurrentBillingMonth(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getNextBillingMonth(billingMonth: string): string {
  const [yearStr, monthStr] = billingMonth.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (month === 12) return `${year + 1}-01`;
  return `${year}-${String(month + 1).padStart(2, '0')}`;
}

function resolveRazorpaySandboxGateway(
  gatewayOverride?: SandboxOrderGateway,
): SandboxOrderGateway {
  if (gatewayOverride) {
    if (gatewayOverride.keyId.startsWith('rzp_live_')) {
      throw ApiError.badRequest(
        'Live Razorpay keys are prohibited; only rzp_test_ sandbox keys are permitted',
      );
    }
    return gatewayOverride;
  }

  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (keyId && keyId.startsWith('rzp_live_')) {
    throw ApiError.badRequest(
      'Live Razorpay keys are prohibited; only rzp_test_ sandbox keys are permitted',
    );
  }

  if (!keyId || !keySecret) {
    throw new ApiError(
      503,
      'Razorpay sandbox dependency missing: configure RAZORPAY_KEY_ID (rzp_test_...) and RAZORPAY_KEY_SECRET',
    );
  }

  if (!keyId.startsWith('rzp_test_')) {
    throw ApiError.badRequest(
      'Invalid Razorpay sandbox key: RAZORPAY_KEY_ID must use rzp_test_ sandbox credentials',
    );
  }

  return {
    keyId,
    async createOrder(payload) {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: payload.amountInPaise,
          currency: payload.currency,
          receipt: payload.receipt,
          notes: payload.notes,
        }),
      });

      if (!response.ok) {
        let message = 'Razorpay sandbox order initiation failed';
        try {
          const errJson = (await response.json()) as {
            error?: { description?: string };
          };
          if (errJson.error?.description) {
            message = `Razorpay sandbox error: ${errJson.error.description}`;
          }
        } catch {
          // Ignore non-JSON gateway errors
        }
        throw new ApiError(502, message);
      }

      const data = (await response.json()) as { id?: string };
      if (!data.id) {
        throw new ApiError(502, 'Razorpay sandbox response missing order identifier');
      }
      return { id: data.id };
    },
  };
}

function mapPaymentDto(payment: PaymentWithRelations) {
  const receiptEligible =
    payment.status === RentPaymentStatus.SUCCESSFUL && Boolean(payment.verifiedAt);

  return {
    id: payment.id,
    agreementId: payment.agreementId,
    propertyId: payment.propertyId,
    propertyTitle: payment.property.title,
    propertyAddress: payment.property.addressLine,
    propertyCity: payment.property.location?.city ?? '',
    tenantId: payment.tenantId,
    tenantName:
      payment.tenant.profile?.fullName ?? payment.tenant.email,
    ownerId: payment.ownerId,
    ownerName:
      payment.owner.profile?.fullName ?? payment.owner.email,
    amount: Number(payment.amount),
    currency: payment.currency,
    billingMonth: payment.billingMonth,
    dueDate: payment.dueDate.toISOString().slice(0, 10),
    paymentMethod: payment.paymentMethod,
    status: payment.status,
    transactionRef: payment.transactionRef,
    razorpayOrderId: payment.razorpayOrderId,
    razorpayPaymentId: payment.razorpayPaymentId,
    receiptNumber: receiptEligible ? payment.receiptNumber : null,
    receiptEligible,
    failureReason: payment.failureReason,
    paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
    verifiedAt: payment.verifiedAt ? payment.verifiedAt.toISOString() : null,
    createdAt: payment.createdAt.toISOString(),
    updatedAt: payment.updatedAt.toISOString(),
  };
}

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function buildRentReceiptPdfBuffer(receipt: {
  receiptNumber: string;
  transactionRef: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  propertyTitle: string;
  propertyAddress: string;
  tenantName: string;
  ownerName: string;
  billingMonth: string;
  amount: number;
  paymentMethod: string;
  paidAt: string | null;
}): Buffer {
  const lines = [
    'ESTATEHUB - VERIFIED RENT PAYMENT RECEIPT (SANDBOX)',
    `Receipt Number: ${receipt.receiptNumber}`,
    `Transaction Reference: ${receipt.transactionRef}`,
    `Razorpay Order ID: ${receipt.razorpayOrderId ?? 'N/A'}`,
    `Razorpay Payment ID: ${receipt.razorpayPaymentId ?? 'N/A'}`,
    `Property: ${receipt.propertyTitle}`,
    `Address: ${receipt.propertyAddress}`,
    `Tenant: ${receipt.tenantName}`,
    `Owner: ${receipt.ownerName}`,
    `Billing Period: ${receipt.billingMonth}`,
    `Amount Paid: INR ${receipt.amount.toLocaleString('en-IN')}`,
    `Payment Method: ${receipt.paymentMethod}`,
    `Paid At: ${receipt.paidAt ?? 'Verified'}`,
    'Mode: Razorpay Sandbox Only - Non-Commercial Simulation',
  ];

  const textOps = lines
    .map((line, index) => {
      const fontSize = index === 0 ? 13 : 10;
      const y = 760 - index * 24;
      return `BT /F1 ${fontSize} Tf 50 ${y} Td (${escapePdfText(line)}) Tj ET`;
    })
    .join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(textOps, 'utf8')} >>\nstream\n${textOps}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

export const tenantPaymentService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async findPaymentTenantId(paymentId: string): Promise<string | null> {
    const payment = await prisma.rentPayment.findUnique({
      where: { id: paymentId },
      select: { tenantId: true },
    });
    return payment?.tenantId ?? null;
  },

  async listTenantPayments(tenantId: string) {
    const [activeAgreements, paymentRecords] = await Promise.all([
      prisma.rentalAgreement.findMany({
        where: {
          tenantId,
          status: { in: ELIGIBLE_AGREEMENT_STATUSES },
        },
        include: {
          property: { select: { id: true, title: true } },
          owner: {
            select: { email: true, profile: { select: { fullName: true } } },
          },
        },
        orderBy: { endDate: 'desc' },
      }),
      prisma.rentPayment.findMany({
        where: { tenantId },
        include: PAYMENT_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const items = paymentRecords.map(mapPaymentDto);
    const currentMonth = getCurrentBillingMonth();
    const primaryLease = activeAgreements[0] ?? null;

    const currentMonthPaid = primaryLease
      ? items.some(
          (p) =>
            p.agreementId === primaryLease.id &&
            p.billingMonth === currentMonth &&
            p.status === RentPaymentStatus.SUCCESSFUL,
        )
      : false;

    const upcomingBillingMonth = currentMonthPaid
      ? getNextBillingMonth(currentMonth)
      : currentMonth;

    const upcomingDueDate = `${upcomingBillingMonth}-05`;
    const monthlyRentDue = primaryLease
      ? currentMonthPaid
        ? 0
        : Number(primaryLease.monthlyRent)
      : 0;

    return {
      items,
      count: items.length,
      summary: {
        activeLeaseId: primaryLease?.id ?? null,
        propertyTitle: primaryLease?.property.title ?? null,
        ownerName:
          primaryLease?.owner.profile?.fullName ??
          primaryLease?.owner.email ??
          null,
        monthlyRent: primaryLease ? Number(primaryLease.monthlyRent) : 0,
        monthlyRentDue,
        currentBillingMonth: currentMonth,
        upcomingBillingMonth,
        upcomingDueDate,
        currentMonthPaid,
        pendingCount: items.filter((p) => p.status === RentPaymentStatus.PENDING)
          .length,
        successfulCount: items.filter(
          (p) => p.status === RentPaymentStatus.SUCCESSFUL,
        ).length,
        failedCount: items.filter((p) => p.status === RentPaymentStatus.FAILED)
          .length,
      },
    };
  },

  async initiateRentPayment(
    tenantId: string,
    actorRole: UserRole,
    input: InitiateRentPaymentInput,
    requestId?: string,
    gatewayOverride?: SandboxOrderGateway,
  ) {
    const agreement = await prisma.rentalAgreement.findUnique({
      where: { id: input.agreementId },
      select: {
        id: true,
        tenantId: true,
        ownerId: true,
        propertyId: true,
        monthlyRent: true,
        status: true,
        property: { select: { title: true } },
      },
    });

    if (!agreement) {
      throw ApiError.notFound('Rental agreement not found');
    }

    if (agreement.tenantId !== tenantId && actorRole !== 'SUPER_ADMIN') {
      throw ApiError.forbidden('You do not have ownership access to this lease');
    }

    if (!ELIGIBLE_AGREEMENT_STATUSES.includes(agreement.status)) {
      throw ApiError.badRequest(
        'Rent payments can only be initiated for active rental agreements',
      );
    }

    const payableAmount = Number(agreement.monthlyRent);
    if (!Number.isFinite(payableAmount) || payableAmount <= 0) {
      throw ApiError.badRequest('Lease monthly rent must be positive');
    }

    const existingSameKey = await prisma.rentPayment.findUnique({
      where: {
        tenantId_idempotencyKey: {
          tenantId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      include: PAYMENT_INCLUDE,
    });

    if (existingSameKey) {
      return {
        reused: true,
        payment: mapPaymentDto(existingSameKey),
        razorpaySandbox: existingSameKey.razorpayOrderId
          ? {
              mode: 'SANDBOX' as const,
              orderId: existingSameKey.razorpayOrderId,
              amountInPaise: Math.round(Number(existingSameKey.amount) * 100),
              currency: existingSameKey.currency,
            }
          : null,
      };
    }

    const existingActiveCycle = await prisma.rentPayment.findFirst({
      where: {
        agreementId: agreement.id,
        billingMonth: input.billingMonth,
        status: {
          in: [RentPaymentStatus.PENDING, RentPaymentStatus.SUCCESSFUL],
        },
      },
      select: { id: true, status: true },
    });

    if (existingActiveCycle) {
      throw ApiError.conflict(
        `Rent for billing period ${input.billingMonth} already has status ${existingActiveCycle.status}`,
      );
    }

    const gateway = resolveRazorpaySandboxGateway(gatewayOverride);
    const transactionRef = `EH-RZP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const amountInPaise = Math.round(payableAmount * 100);

    const sandboxOrder = await gateway.createOrder({
      amountInPaise,
      currency: 'INR',
      receipt: transactionRef,
      notes: {
        mode: 'SANDBOX',
        agreementId: agreement.id,
        billingMonth: input.billingMonth,
        tenantId,
      },
    });

    try {
      const created = await prisma.$transaction(async (tx) => {
        const duplicateInTx = await tx.rentPayment.findFirst({
          where: {
            agreementId: agreement.id,
            billingMonth: input.billingMonth,
            status: {
              in: [RentPaymentStatus.PENDING, RentPaymentStatus.SUCCESSFUL],
            },
          },
          select: { id: true },
        });

        if (duplicateInTx) {
          throw ApiError.conflict(
            `Rent for billing period ${input.billingMonth} has already been initiated or paid`,
          );
        }

        const record = await tx.rentPayment.create({
          data: {
            agreementId: agreement.id,
            tenantId,
            ownerId: agreement.ownerId,
            propertyId: agreement.propertyId,
            amount: agreement.monthlyRent,
            currency: 'INR',
            billingMonth: input.billingMonth,
            dueDate: getBillingDueDate(input.billingMonth),
            paymentMethod: input.paymentMethod,
            status: RentPaymentStatus.PENDING,
            idempotencyKey: input.idempotencyKey,
            transactionRef,
            razorpayOrderId: sandboxOrder.id,
          },
          include: PAYMENT_INCLUDE,
        });

        await tx.notification.create({
          data: {
            userId: tenantId,
            title: 'Rent Payment Initiated (Sandbox)',
            message: `Sandbox Razorpay order ${sandboxOrder.id} created for ${agreement.property.title} (${input.billingMonth}).`,
            type: NotificationType.INFO,
            link: '/tenant/payments',
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: tenantId,
            actorRole,
            action: 'RENT_PAYMENT_INITIATED',
            entityType: 'RENT_PAYMENT',
            entityId: record.id,
            requestId,
            metadata: {
              agreementId: agreement.id,
              billingMonth: input.billingMonth,
              amount: payableAmount,
              razorpayOrderId: sandboxOrder.id,
              mode: 'SANDBOX',
            },
          },
        });

        return record;
      });

      return {
        reused: false,
        payment: mapPaymentDto(created),
        razorpaySandbox: {
          mode: 'SANDBOX' as const,
          keyId: gateway.keyId,
          orderId: sandboxOrder.id,
          amountInPaise,
          currency: 'INR',
        },
      };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw ApiError.conflict(
          'Duplicate rent payment initiation detected for this idempotency key',
        );
      }
      throw err;
    }
  },

  async getRentPaymentById(paymentId: string) {
    const payment = await prisma.rentPayment.findUnique({
      where: { id: paymentId },
      include: PAYMENT_INCLUDE,
    });

    if (!payment) {
      throw ApiError.notFound('Rent payment record not found');
    }

    return mapPaymentDto(payment);
  },

  async getPaymentReceipt(paymentId: string) {
    const payment = await prisma.rentPayment.findUnique({
      where: { id: paymentId },
      include: PAYMENT_INCLUDE,
    });

    if (!payment) {
      throw ApiError.notFound('Rent payment record not found');
    }

    if (
      payment.status !== RentPaymentStatus.SUCCESSFUL ||
      !payment.verifiedAt
    ) {
      throw ApiError.badRequest(
        'Payment receipt can only be issued after verified payment success',
      );
    }

    const dto = mapPaymentDto(payment);
    return {
      receiptNumber:
        dto.receiptNumber ?? `RCPT-${dto.transactionRef.slice(-8)}`,
      transactionRef: dto.transactionRef,
      razorpayOrderId: dto.razorpayOrderId,
      razorpayPaymentId: dto.razorpayPaymentId,
      agreementId: dto.agreementId,
      propertyTitle: dto.propertyTitle,
      propertyAddress: dto.propertyAddress,
      tenantName: dto.tenantName,
      ownerName: dto.ownerName,
      billingMonth: dto.billingMonth,
      amount: dto.amount,
      currency: dto.currency,
      paymentMethod: dto.paymentMethod,
      paidAt: dto.paidAt,
      verifiedAt: dto.verifiedAt,
      sandboxMode: true,
    };
  },
};
