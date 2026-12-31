import crypto from 'node:crypto';
import { TransactionStatus, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const createRefundSchema = z
  .object({
    transactionId: z.string().uuid('Valid transaction ID is required'),
    amountPaise: z.number().int().positive('amountPaise must be positive integer'),
    reason: z.string().trim().min(5, 'Refund reason must be at least 5 characters').max(500),
  })
  .strict();

export const decideRefundParamsSchema = z.object({
  refundId: z.string().uuid('Valid refund ID is required'),
});

export const decideRefundSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export type CreateRefundInput = z.infer<typeof createRefundSchema>;
export type DecideRefundInput = z.infer<typeof decideRefundSchema>;

const ELIGIBLE_STATUSES = new Set<TransactionStatus>([
  TransactionStatus.CAPTURED,
  TransactionStatus.SETTLED,
]);

export const financeRefundService = {
  async requestRefund(
    actorId: string,
    actorRole: UserRole,
    input: CreateRefundInput,
    httpRequestId?: string,
  ) {
    const tx = await prisma.financialTransaction.findUnique({
      where: { id: input.transactionId },
    });
    if (!tx) throw ApiError.notFound('Transaction not found');

    if (actorRole !== 'FINANCE_MANAGER' && actorRole !== 'SUPER_ADMIN' && tx.payerId !== actorId) {
      throw ApiError.forbidden('You are not authorized to request a refund for this transaction');
    }

    if (!ELIGIBLE_STATUSES.has(tx.status)) {
      throw ApiError.badRequest(`Transaction in status ${tx.status} is not eligible for refund`);
    }

    const priorRefunds = await prisma.auditLog.findMany({
      where: {
        entityType: 'FINANCE_REFUND',
        action: 'FINANCE_REFUND_DECIDED',
      },
    });

    const alreadyRefundedPaise = priorRefunds.reduce((sum, log) => {
      const m = log.metadata as Record<string, unknown> | null;
      if (m?.transactionId === tx.id && m?.decision === 'APPROVED') {
        return sum + Number(m.amountPaise ?? 0);
      }
      return sum;
    }, 0);

    const refundableBalancePaise = Number(tx.amountPaise) - alreadyRefundedPaise;
    if (input.amountPaise > refundableBalancePaise) {
      throw ApiError.badRequest(
        `Requested refund (${input.amountPaise} paise) exceeds refundable balance (${refundableBalancePaise} paise)`,
      );
    }

    const refundId = crypto.randomUUID();
    const record = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'FINANCE_REFUND_REQUESTED',
        entityType: 'FINANCE_REFUND',
        entityId: refundId,
        requestId: httpRequestId,
        metadata: {
          refundId,
          transactionId: tx.id,
          transactionRef: tx.reference,
          amountPaise: input.amountPaise,
          refundableBalancePaise,
          reason: input.reason,
          status: 'PENDING',
        },
      },
    });

    return {
      refundId,
      transactionId: tx.id,
      amountPaise: input.amountPaise,
      amountInr: Number((input.amountPaise / 100).toFixed(2)),
      refundableBalancePaise,
      reason: input.reason,
      status: 'PENDING',
      requestedAt: record.createdAt,
    };
  },

  async decideRefund(
    refundId: string,
    actorId: string,
    actorRole: UserRole,
    input: DecideRefundInput,
    httpRequestId?: string,
  ) {
    const reqLog = await prisma.auditLog.findFirst({
      where: {
        entityType: 'FINANCE_REFUND',
        entityId: refundId,
        action: 'FINANCE_REFUND_REQUESTED',
      },
    });
    if (!reqLog) throw ApiError.notFound('Refund request not found');

    const alreadyDecided = await prisma.auditLog.findFirst({
      where: {
        entityType: 'FINANCE_REFUND',
        entityId: refundId,
        action: 'FINANCE_REFUND_DECIDED',
      },
    });
    if (alreadyDecided) throw ApiError.conflict('Refund request has already been decided');

    const reqMeta = reqLog.metadata as Record<string, unknown>;
    const sandboxRefundId =
      input.decision === 'APPROVED' ? `rfnd_sbx_${crypto.randomBytes(6).toString('hex')}` : null;

    await prisma.$transaction(async (db) => {
      if (
        input.decision === 'APPROVED' &&
        Number(reqMeta.amountPaise) >= Number(reqMeta.refundableBalancePaise)
      ) {
        await db.financialTransaction.update({
          where: { id: String(reqMeta.transactionId) },
          data: { status: TransactionStatus.REFUNDED },
        });
      }

      await db.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'FINANCE_REFUND_DECIDED',
          entityType: 'FINANCE_REFUND',
          entityId: refundId,
          requestId: httpRequestId,
          metadata: {
            refundId,
            transactionId: reqMeta.transactionId,
            amountPaise: reqMeta.amountPaise,
            decision: input.decision,
            note: input.note ?? null,
            sandbox: true,
            sandboxRefundId,
          },
        },
      });
    });

    return {
      refundId,
      transactionId: reqMeta.transactionId,
      amountPaise: reqMeta.amountPaise,
      decision: input.decision,
      sandbox: true,
      sandboxRefundId,
      decidedBy: actorId,
    };
  },
};
