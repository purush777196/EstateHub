import { TransactionStatus, TransactionType, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const calculateCommissionSchema = z
  .object({
    transactionId: z.string().uuid('Valid deal transaction ID is required'),
    agentId: z.string().uuid('Valid agent ID is required'),
    rateBps: z
      .number()
      .int('rateBps must be an integer (100 bps = 1%)')
      .min(1)
      .max(2500, 'Commission rate cannot exceed 25% (2500 bps)')
      .optional(),
  })
  .strict();

export type CalculateCommissionInput = z.infer<typeof calculateCommissionSchema>;

const ELIGIBLE_TYPES = new Set<TransactionType>([
  TransactionType.PURCHASE_PAYMENT,
  TransactionType.RENT_PAYMENT,
  TransactionType.BOOKING_DEPOSIT,
]);

const ELIGIBLE_STATUSES = new Set<TransactionStatus>([
  TransactionStatus.CAPTURED,
  TransactionStatus.SETTLED,
]);

export const DEFAULT_COMMISSION_BPS: Record<string, number> = {
  PURCHASE_PAYMENT: 200, // 2.00%
  RENT_PAYMENT: 500, // 5.00%
  BOOKING_DEPOSIT: 150, // 1.50%
};

export function computeCommissionPaise(dealPaise: number, rateBps: number): number {
  return Math.round((dealPaise * rateBps) / 10000);
}

export const financeCommissionService = {
  async calculateAndRecord(
    actorId: string,
    actorRole: UserRole,
    input: CalculateCommissionInput,
    httpRequestId?: string,
  ) {
    const tx = await prisma.financialTransaction.findUnique({
      where: { id: input.transactionId },
    });
    if (!tx) throw ApiError.notFound('Deal transaction not found');

    if (!ELIGIBLE_TYPES.has(tx.type) || !ELIGIBLE_STATUSES.has(tx.status)) {
      throw ApiError.badRequest(
        `Commission requires a CAPTURED/SETTLED deal transaction (got ${tx.type} / ${tx.status})`,
      );
    }

    const rateBps = input.rateBps ?? DEFAULT_COMMISSION_BPS[tx.type] ?? 200;
    const dealAmountPaise = Number(tx.amountPaise);
    const commissionPaise = computeCommissionPaise(dealAmountPaise, rateBps);

    const record = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'AGENT_COMMISSION_CALCULATED',
        entityType: 'FINANCE_COMMISSION',
        entityId: tx.id,
        requestId: httpRequestId,
        metadata: {
          transactionId: tx.id,
          transactionRef: tx.reference,
          agentId: input.agentId,
          dealType: tx.type,
          dealAmountPaise,
          rateBps,
          ratePercent: Number((rateBps / 100).toFixed(2)),
          commissionPaise,
          commissionInr: Number((commissionPaise / 100).toFixed(2)),
          roundingMode: 'HALF_UP_INT_PAISE',
        },
      },
    });

    return {
      calculationId: record.id,
      ...(record.metadata as Record<string, unknown>),
      calculatedAt: record.createdAt,
    };
  },

  async listCommissions(agentId?: string) {
    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: 'FINANCE_COMMISSION',
        action: 'AGENT_COMMISSION_CALCULATED',
      },
      orderBy: { createdAt: 'desc' },
    });

    return logs
      .filter((l) => {
        if (!agentId) return true;
        const m = l.metadata as Record<string, unknown> | null;
        return m?.agentId === agentId;
      })
      .map((l) => ({
        calculationId: l.id,
        ...(l.metadata as Record<string, unknown>),
        calculatedAt: l.createdAt,
      }));
  },
};
