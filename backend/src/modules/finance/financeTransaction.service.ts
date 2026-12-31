import crypto from 'node:crypto';
import {
  TransactionStatus,
  TransactionType,
  type UserRole,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const createTransactionSchema = z
  .object({
    type: z.nativeEnum(TransactionType),
    amountPaise: z
      .number()
      .int('amountPaise must be an integer in paise')
      .positive('amountPaise must be greater than zero')
      .max(Number.MAX_SAFE_INTEGER),
    paymentMethod: z.enum(['UPI', 'CARD', 'NETBANKING', 'BANK_TRANSFER', 'WALLET']),
    idempotencyKey: z.string().trim().min(6).max(120).optional(),
    payerId: z.string().uuid().optional(),
    payeeId: z.string().uuid().optional(),
    propertyId: z.string().uuid().optional(),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export const transactionParamsSchema = z.object({
  id: z.string().uuid('Valid transaction ID is required'),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

export function generateTransactionRef(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TXN-${date}-${rand}`;
}

export function serializeTransaction<T extends { amountPaise: bigint | number }>(tx: T) {
  const paise = Number(tx.amountPaise);
  return {
    ...tx,
    amountPaise: paise,
    amountInr: Number((paise / 100).toFixed(2)),
  };
}

export const financeTransactionService = {
  async createTransaction(
    actorId: string,
    actorRole: UserRole,
    input: CreateTransactionInput,
    httpRequestId?: string,
  ) {
    if (input.idempotencyKey) {
      const existing = await prisma.financialTransaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        return { duplicate: true, transaction: serializeTransaction(existing) };
      }
    }

    const reference = generateTransactionRef();
    const created = await prisma.$transaction(async (tx) => {
      const record = await tx.financialTransaction.create({
        data: {
          reference,
          idempotencyKey: input.idempotencyKey ?? null,
          type: input.type,
          status: TransactionStatus.PENDING,
          amountPaise: BigInt(input.amountPaise),
          currency: 'INR',
          paymentMethod: input.paymentMethod,
          payerId: input.payerId ?? null,
          payeeId: input.payeeId ?? null,
          propertyId: input.propertyId ?? null,
          description: input.description ?? null,
          createdById: actorId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'FINANCE_TRANSACTION_CREATED',
          entityType: 'FINANCE_TRANSACTION',
          entityId: record.id,
          requestId: httpRequestId,
          metadata: { reference, type: input.type, amountPaise: input.amountPaise },
        },
      });

      return record;
    });

    return { duplicate: false, transaction: serializeTransaction(created) };
  },

  async getById(id: string) {
    const tx = await prisma.financialTransaction.findUnique({ where: { id } });
    if (!tx) throw ApiError.notFound('Financial transaction not found');
    return serializeTransaction(tx);
  },
};
