import crypto from 'node:crypto';
import { TransactionStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { serializeTransaction } from './financeTransaction.service.js';

export const webhookPayloadSchema = z
  .object({
    eventId: z.string().trim().min(6).max(120),
    orderId: z.string().trim().min(6).max(120),
    paymentId: z.string().trim().min(6).max(120).optional(),
    status: z.enum(['AUTHORIZED', 'CAPTURED', 'SETTLED', 'FAILED', 'CANCELLED']),
    amountPaise: z.number().int().positive(),
  })
  .strict();

export const paymentStatusParamsSchema = z.object({
  transactionId: z.string().uuid('Valid transaction ID is required'),
});

export type WebhookPayloadInput = z.infer<typeof webhookPayloadSchema>;

const ALLOWED_TRANSITIONS: Record<TransactionStatus, TransactionStatus[]> = {
  PENDING: [
    TransactionStatus.AUTHORIZED,
    TransactionStatus.CAPTURED,
    TransactionStatus.FAILED,
    TransactionStatus.CANCELLED,
  ],
  AUTHORIZED: [
    TransactionStatus.CAPTURED,
    TransactionStatus.FAILED,
    TransactionStatus.CANCELLED,
  ],
  CAPTURED: [TransactionStatus.SETTLED, TransactionStatus.REFUNDED],
  SETTLED: [TransactionStatus.REFUNDED],
  FAILED: [],
  REFUNDED: [],
  CANCELLED: [],
};

export function computeWebhookSignature(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyWebhookSignature(
  rawPayload: string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader) return false;
  const expected = computeWebhookSignature(rawPayload, secret);
  const sigBuf = Buffer.from(signatureHeader, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export const paymentWebhookService = {
  async processWebhook(
    payload: WebhookPayloadInput,
    signatureHeader: string | undefined,
    httpRequestId?: string,
  ) {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? 'sandbox_webhook_secret_dev';
    const rawBody = JSON.stringify(payload);
    if (!verifyWebhookSignature(rawBody, signatureHeader, secret)) {
      throw ApiError.unauthorized('Invalid payment webhook signature');
    }

    const alreadyProcessed = await prisma.auditLog.findFirst({
      where: {
        entityType: 'PAYMENT_WEBHOOK_EVENT',
        entityId: payload.eventId,
        action: 'PAYMENT_WEBHOOK_PROCESSED',
      },
      select: { id: true },
    });

    if (alreadyProcessed) {
      return {
        duplicate: true,
        credited: false,
        eventId: payload.eventId,
        orderId: payload.orderId,
      };
    }

    const tx = await prisma.financialTransaction.findUnique({
      where: { gatewayOrderId: payload.orderId },
    });
    if (!tx) throw ApiError.notFound('Transaction not found for gateway order');

    if (BigInt(payload.amountPaise) !== tx.amountPaise) {
      throw ApiError.badRequest('Webhook amount does not match transaction amount');
    }

    const nextStatus = payload.status as TransactionStatus;
    const allowed = ALLOWED_TRANSITIONS[tx.status] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw ApiError.badRequest(
        `Invalid payment status transition from ${tx.status} to ${nextStatus}`,
      );
    }

    const updated = await prisma.$transaction(async (db) => {
      const record = await db.financialTransaction.update({
        where: { id: tx.id },
        data: {
          status: nextStatus,
          ...(payload.paymentId ? { gatewayPaymentId: payload.paymentId } : {}),
          ...(nextStatus === TransactionStatus.SETTLED ? { settledAt: new Date() } : {}),
        },
      });

      await db.auditLog.create({
        data: {
          action: 'PAYMENT_WEBHOOK_PROCESSED',
          entityType: 'PAYMENT_WEBHOOK_EVENT',
          entityId: payload.eventId,
          requestId: httpRequestId,
          metadata: {
            transactionId: tx.id,
            orderId: payload.orderId,
            paymentId: payload.paymentId ?? null,
            fromStatus: tx.status,
            toStatus: nextStatus,
            amountPaise: payload.amountPaise,
          },
        },
      });

      return record;
    });

    return {
      duplicate: false,
      credited: nextStatus === TransactionStatus.CAPTURED || nextStatus === TransactionStatus.SETTLED,
      eventId: payload.eventId,
      transaction: serializeTransaction(updated),
    };
  },

  async getStatus(transactionId: string) {
    const tx = await prisma.financialTransaction.findUnique({
      where: { id: transactionId },
    });
    if (!tx) throw ApiError.notFound('Financial transaction not found');
    return serializeTransaction(tx);
  },
};
