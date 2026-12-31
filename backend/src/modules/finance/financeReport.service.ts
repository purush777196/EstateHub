import { Prisma, TransactionStatus, TransactionType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const financeReportQuerySchema = z
  .object({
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
  })
  .refine((q) => !q.fromDate || !q.toDate || q.fromDate <= q.toDate, {
    message: 'fromDate must be on or before toDate',
    path: ['toDate'],
  });

export type FinanceReportQuery = z.infer<typeof financeReportQuerySchema>;

function toInr(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

export const financeReportService = {
  async getSummary(query: FinanceReportQuery) {
    const where: Prisma.FinancialTransactionWhereInput = {};
    if (query.fromDate || query.toDate) {
      where.createdAt = {
        ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
        ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
      };
    }

    const rows = await prisma.financialTransaction.findMany({
      where,
      select: {
        type: true,
        status: true,
        amountPaise: true,
        paymentMethod: true,
        reference: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    let settledInflowPaise = 0;
    let refundsPaise = 0;
    let expensesPaise = 0;
    const byMethod: Record<string, number> = {};

    for (const r of rows) {
      const paise = Number(r.amountPaise);
      if (r.type === TransactionType.PLATFORM_EXPENSE) {
        expensesPaise += paise;
      } else if (r.type === TransactionType.REFUND || r.status === TransactionStatus.REFUNDED) {
        refundsPaise += paise;
      } else if (r.status === TransactionStatus.SETTLED || r.status === TransactionStatus.CAPTURED) {
        settledInflowPaise += paise;
        byMethod[r.paymentMethod] = (byMethod[r.paymentMethod] ?? 0) + paise;
      }
    }

    const netRevenuePaise = settledInflowPaise - refundsPaise - expensesPaise;

    return {
      currency: 'INR',
      dateRange: {
        fromDate: query.fromDate ?? null,
        toDate: query.toDate ?? null,
      },
      totalRecords: rows.length,
      settledInflowPaise,
      settledInflowInr: toInr(settledInflowPaise),
      refundsPaise,
      refundsInr: toInr(refundsPaise),
      expensesPaise,
      expensesInr: toInr(expensesPaise),
      netRevenuePaise,
      netRevenueInr: toInr(netRevenuePaise),
      byPaymentMethodPaise: byMethod,
      rows,
      generatedAt: new Date().toISOString(),
    };
  },

  async exportCsv(query: FinanceReportQuery) {
    const summary = await this.getSummary(query);
    const header = 'reference,type,status,paymentMethod,amountPaise,amountInr,createdAt';
    const lines = summary.rows.map((r) => {
      const paise = Number(r.amountPaise);
      return [
        r.reference,
        r.type,
        r.status,
        r.paymentMethod,
        paise,
        toInr(paise),
        new Date(r.createdAt).toISOString(),
      ].join(',');
    });
    return {
      filename: `estatehub-finance-report-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: [header, ...lines].join('\n'),
    };
  },
};
