import { Prisma, TransactionStatus, TransactionType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { serializeTransaction } from './financeTransaction.service.js';

export const transactionFilterQuerySchema = z
  .object({
    status: z.nativeEnum(TransactionStatus).optional(),
    type: z.nativeEnum(TransactionType).optional(),
    paymentMethod: z.enum(['UPI', 'CARD', 'NETBANKING', 'BANK_TRANSFER', 'WALLET']).optional(),
    search: z.string().trim().max(100).optional(),
    fromDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'fromDate must be YYYY-MM-DD')
      .optional(),
    toDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'toDate must be YYYY-MM-DD')
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine((q) => !q.fromDate || !q.toDate || q.fromDate <= q.toDate, {
    message: 'fromDate must be on or before toDate',
    path: ['toDate'],
  });

export type TransactionFilterQuery = z.infer<typeof transactionFilterQuerySchema>;

export const financeTransactionFilterService = {
  async listTransactions(query: TransactionFilterQuery) {
    const where: Prisma.FinancialTransactionWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.type) where.type = query.type;
    if (query.paymentMethod) where.paymentMethod = query.paymentMethod;
    if (query.search) {
      where.OR = [
        { reference: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.fromDate || query.toDate) {
      where.createdAt = {
        ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
        ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [rows, total] = await Promise.all([
      prisma.financialTransaction.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: query.sortOrder },
      }),
      prisma.financialTransaction.count({ where }),
    ]);

    return {
      items: rows.map((r) => serializeTransaction(r)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },
};
