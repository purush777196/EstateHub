import crypto from 'node:crypto';
import { TransactionStatus, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { serializeTransaction } from './financeTransaction.service.js';

export const createSandboxOrderSchema = z
  .object({
    transactionId: z.string().uuid('Valid transaction ID is required'),
  })
  .strict();

export type CreateSandboxOrderInput = z.infer<typeof createSandboxOrderSchema>;

export const paymentGatewayService = {
  async createSandboxOrder(
    actorId: string,
    actorRole: UserRole,
    input: CreateSandboxOrderInput,
    httpRequestId?: string,
  ) {
    const tx = await prisma.financialTransaction.findUnique({
      where: { id: input.transactionId },
    });
    if (!tx) throw ApiError.notFound('Financial transaction not found');

    if (tx.status !== TransactionStatus.PENDING) {
      throw ApiError.badRequest(`Cannot create gateway order for transaction in status ${tx.status}`);
    }

    if (tx.gatewayOrderId) {
      return {
        sandbox: true,
        orderId: tx.gatewayOrderId,
        currency: tx.currency,
        amountPaise: Number(tx.amountPaise),
        transaction: serializeTransaction(tx),
        reused: true,
      };
    }

    const orderId = `order_sbx_${crypto.randomBytes(8).toString('hex')}`;
    const publicKeyHint = process.env.PAYMENT_SANDBOX_KEY_ID
      ? `${process.env.PAYMENT_SANDBOX_KEY_ID.slice(0, 8)}***`
      : 'sbx_local_mode';

    const updated = await prisma.$transaction(async (db) => {
      const record = await db.financialTransaction.update({
        where: { id: tx.id },
        data: { gatewayOrderId: orderId },
      });

      await db.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'PAYMENT_SANDBOX_ORDER_CREATED',
          entityType: 'FINANCE_TRANSACTION',
          entityId: tx.id,
          requestId: httpRequestId,
          metadata: { orderId, sandbox: true, amountPaise: Number(tx.amountPaise) },
        },
      });

      return record;
    });

    return {
      sandbox: true,
      orderId,
      keyHint: publicKeyHint,
      currency: updated.currency,
      amountPaise: Number(updated.amountPaise),
      amountInr: Number((Number(updated.amountPaise) / 100).toFixed(2)),
      receipt: updated.reference,
      reused: false,
    };
  },
};
