import crypto from 'node:crypto';
import { TransactionStatus, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const invoiceTransactionParamsSchema = z.object({
  transactionId: z.string().uuid('Valid transaction ID is required'),
});

const CONFIRMED_STATUSES = new Set<TransactionStatus>([
  TransactionStatus.CAPTURED,
  TransactionStatus.SETTLED,
]);

const FINANCE_ROLES = new Set<UserRole>(['FINANCE_MANAGER', 'SUPER_ADMIN']);

export function generateInvoiceRef(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${date}-${rand}`;
}

export const financeInvoiceService = {
  async generateInvoice(
    transactionId: string,
    actorId: string,
    actorRole: UserRole,
    httpRequestId?: string,
  ) {
    const tx = await prisma.financialTransaction.findUnique({
      where: { id: transactionId },
    });
    if (!tx) throw ApiError.notFound('Financial transaction not found');

    if (!FINANCE_ROLES.has(actorRole) && tx.payerId !== actorId) {
      throw ApiError.forbidden('You are not authorized to generate an invoice for this transaction');
    }

    if (!CONFIRMED_STATUSES.has(tx.status)) {
      throw ApiError.badRequest(
        `Invoices can only be generated for CAPTURED or SETTLED transactions (current: ${tx.status})`,
      );
    }

    const existing = await prisma.auditLog.findFirst({
      where: {
        entityType: 'FINANCE_INVOICE',
        entityId: transactionId,
        action: 'FINANCE_INVOICE_GENERATED',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existing) {
      return {
        reused: true,
        invoice: existing.metadata as Record<string, unknown>,
      };
    }

    const invoiceRef = generateInvoiceRef();
    const amountPaise = Number(tx.amountPaise);
    const invoice = {
      invoiceRef,
      transactionId: tx.id,
      transactionRef: tx.reference,
      type: tx.type,
      status: tx.status,
      currency: tx.currency,
      amountPaise,
      amountInr: Number((amountPaise / 100).toFixed(2)),
      paymentMethod: tx.paymentMethod,
      payerId: tx.payerId,
      propertyId: tx.propertyId,
      description: tx.description,
      issuedAt: new Date().toISOString(),
    };

    await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'FINANCE_INVOICE_GENERATED',
        entityType: 'FINANCE_INVOICE',
        entityId: transactionId,
        requestId: httpRequestId,
        metadata: invoice,
      },
    });

    return { reused: false, invoice };
  },

  async formatInvoiceDownload(transactionId: string, actorId: string, actorRole: UserRole) {
    const result = await this.generateInvoice(transactionId, actorId, actorRole);
    const inv = result.invoice;
    const text = [
      'ESTATEHUB TAX INVOICE (INTERNAL RECEIPT)',
      `Invoice Reference : ${inv.invoiceRef}`,
      `Transaction Ref   : ${inv.transactionRef}`,
      `Type              : ${inv.type}`,
      `Status            : ${inv.status}`,
      `Amount            : ${inv.currency} ${inv.amountInr}`,
      `Payment Method    : ${inv.paymentMethod}`,
      `Issued At         : ${inv.issuedAt}`,
    ].join('\n');

    return {
      filename: `${inv.invoiceRef}.txt`,
      content: text,
      invoice: inv,
    };
  },
};
