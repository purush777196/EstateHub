import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const reconciliationEntrySchema = z.object({
  gatewayOrderId: z.string().trim().min(3).max(120),
  gatewayPaymentId: z.string().trim().max(120).optional(),
  amountPaise: z.number().int().positive(),
  status: z.enum(['CAPTURED', 'SETTLED', 'FAILED', 'REFUNDED']),
});

export const runReconciliationSchema = z
  .object({
    label: z.string().trim().min(2).max(120).default('Manual Reconciliation Run'),
    gatewayRecords: z.array(reconciliationEntrySchema).min(1).max(500),
  })
  .strict();

export type RunReconciliationInput = z.infer<typeof runReconciliationSchema>;

export const financeReconciliationService = {
  async reconcile(
    actorId: string,
    actorRole: UserRole,
    input: RunReconciliationInput,
    httpRequestId?: string,
  ) {
    const orderIds = input.gatewayRecords.map((r) => r.gatewayOrderId);
    const internals = await prisma.financialTransaction.findMany({
      where: { gatewayOrderId: { in: orderIds } },
    });

    const internalByOrder = new Map(internals.map((tx) => [tx.gatewayOrderId, tx]));
    const results: Array<Record<string, unknown>> = [];
    let matchedCount = 0;
    let discrepancyCount = 0;

    for (const gw of input.gatewayRecords) {
      const tx = internalByOrder.get(gw.gatewayOrderId);
      if (!tx) {
        discrepancyCount++;
        results.push({
          gatewayOrderId: gw.gatewayOrderId,
          result: 'MISSING_INTERNAL',
          gatewayAmountPaise: gw.amountPaise,
          internalAmountPaise: null,
        });
        continue;
      }

      const internalPaise = Number(tx.amountPaise);
      if (internalPaise !== gw.amountPaise) {
        discrepancyCount++;
        results.push({
          gatewayOrderId: gw.gatewayOrderId,
          transactionId: tx.id,
          result: 'AMOUNT_MISMATCH',
          gatewayAmountPaise: gw.amountPaise,
          internalAmountPaise: internalPaise,
          deltaPaise: gw.amountPaise - internalPaise,
        });
      } else if (tx.status !== gw.status) {
        discrepancyCount++;
        results.push({
          gatewayOrderId: gw.gatewayOrderId,
          transactionId: tx.id,
          result: 'STATUS_MISMATCH',
          gatewayStatus: gw.status,
          internalStatus: tx.status,
        });
      } else {
        matchedCount++;
        results.push({
          gatewayOrderId: gw.gatewayOrderId,
          transactionId: tx.id,
          result: 'MATCHED',
          amountPaise: internalPaise,
        });
      }
    }

    const runLog = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'FINANCE_RECONCILIATION_RUN',
        entityType: 'FINANCE_RECONCILIATION',
        entityId: input.label,
        requestId: httpRequestId,
        metadata: {
          label: input.label,
          totalChecked: input.gatewayRecords.length,
          matchedCount,
          discrepancyCount,
          originalsAltered: false,
        },
      },
    });

    return {
      runId: runLog.id,
      label: input.label,
      totalChecked: input.gatewayRecords.length,
      matchedCount,
      discrepancyCount,
      originalsAltered: false,
      results,
      ranAt: runLog.createdAt,
    };
  },
};
