import { Prisma, TransactionStatus, TransactionType, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { generateTransactionRef, serializeTransaction } from './financeTransaction.service.js';

export const EXPENSE_CATEGORIES = [
  'HOSTING',
  'MARKETING',
  'LEGAL_FEES',
  'PAYMENT_FEES',
  'OPERATIONS',
  'SALARIES',
  'OTHER',
] as const;

export const createExpenseSchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES),
    amountPaise: z.number().int('amountPaise must be integer').positive('amountPaise must be positive'),
    vendor: z.string().trim().min(2).max(150),
    description: z.string().trim().min(3).max(500),
    paymentMethod: z.enum(['BANK_TRANSFER', 'CARD', 'UPI', 'NETBANKING', 'WALLET']).default('BANK_TRANSFER'),
    incurredDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'incurredDate must be YYYY-MM-DD'),
  })
  .strict();

export const listExpensesQuerySchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;

export const financeExpenseService = {
  async createExpense(
    actorId: string,
    actorRole: UserRole,
    input: CreateExpenseInput,
    httpRequestId?: string,
  ) {
    const reference = generateTransactionRef();
    const created = await prisma.$transaction(async (db) => {
      const record = await db.financialTransaction.create({
        data: {
          reference,
          type: TransactionType.PLATFORM_EXPENSE,
          status: TransactionStatus.SETTLED,
          amountPaise: BigInt(input.amountPaise),
          currency: 'INR',
          paymentMethod: input.paymentMethod,
          description: input.description,
          createdById: actorId,
          settledAt: new Date(`${input.incurredDate}T00:00:00.000Z`),
          metadata: {
            category: input.category,
            vendor: input.vendor,
            incurredDate: input.incurredDate,
          },
        },
      });

      await db.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'PLATFORM_EXPENSE_CREATED',
          entityType: 'FINANCE_EXPENSE',
          entityId: record.id,
          requestId: httpRequestId,
          metadata: {
            reference,
            category: input.category,
            vendor: input.vendor,
            amountPaise: input.amountPaise,
            incurredDate: input.incurredDate,
          },
        },
      });

      return record;
    });

    return serializeTransaction(created);
  },

  async listExpenses(query: ListExpensesQuery) {
    const where: Prisma.FinancialTransactionWhereInput = {
      type: TransactionType.PLATFORM_EXPENSE,
    };
    const rows = await prisma.financialTransaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    const filtered = rows
      .filter((r) => {
        if (!query.category) return true;
        const m = r.metadata as Record<string, unknown> | null;
        return m?.category === query.category;
      })
      .map((r) => serializeTransaction(r));

    const skip = (query.page - 1) * query.limit;
    return {
      items: filtered.slice(skip, skip + query.limit),
      pagination: {
        page: query.page,
        limit: query.limit,
        total: filtered.length,
        totalPages: Math.max(1, Math.ceil(filtered.length / query.limit)),
      },
    };
  },
};
