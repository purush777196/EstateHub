import crypto from 'node:crypto';
import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const saleAgreementParamsSchema = z.object({
  id: z.string().uuid('Valid sale agreement ID is required'),
});

export const createSaleAgreementSchema = z
  .object({
    propertyId: z.string().uuid('Valid property ID is required'),
    buyerId: z.string().uuid('Valid buyer ID is required'),
    sellerId: z.string().uuid('Valid seller ID is required'),
    agreedAmountPaise: z.number().int().positive('agreedAmountPaise must be a positive integer'),
    termsSummary: z.string().trim().min(10).max(5000),
  })
  .strict();

export const updateSaleAgreementStatusSchema = z
  .object({
    status: z.enum(['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'EXECUTED', 'CANCELLED']),
    reviewNote: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CreateSaleAgreementInput = z.infer<typeof createSaleAgreementSchema>;
export type UpdateSaleAgreementStatusInput = z.infer<typeof updateSaleAgreementStatusSchema>;

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['IN_REVIEW', 'CANCELLED'],
  IN_REVIEW: ['CHANGES_REQUESTED', 'APPROVED', 'CANCELLED'],
  CHANGES_REQUESTED: ['IN_REVIEW', 'CANCELLED'],
  APPROVED: ['EXECUTED', 'CANCELLED'],
  EXECUTED: [],
  CANCELLED: [],
};

const LEGAL_STAFF = new Set<UserRole>(['LEGAL_OFFICER', 'SUPER_ADMIN']);

export const legalSaleAgreementService = {
  async createDraft(
    actorId: string,
    actorRole: UserRole,
    input: CreateSaleAgreementInput,
    httpRequestId?: string,
  ) {
    const property = await prisma.property.findUnique({
      where: { id: input.propertyId },
      select: { id: true, ownerId: true, title: true },
    });
    if (!property) throw ApiError.notFound('Property not found');

    if (property.ownerId !== input.sellerId && actorRole !== 'SUPER_ADMIN') {
      throw ApiError.badRequest('sellerId does not match the property owner record');
    }

    const agreementId = crypto.randomUUID();
    const data = {
      agreementId,
      propertyId: input.propertyId,
      propertyTitle: property.title,
      buyerId: input.buyerId,
      sellerId: input.sellerId,
      agreedAmountPaise: input.agreedAmountPaise,
      agreedAmountInr: Number((input.agreedAmountPaise / 100).toFixed(2)),
      termsSummary: input.termsSummary,
      status: 'DRAFT',
    };

    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'SALE_AGREEMENT_CREATED',
        entityType: 'LEGAL_SALE_AGREEMENT',
        entityId: agreementId,
        requestId: httpRequestId,
        metadata: data,
      },
    });

    return { ...data, createdBy: actorId, createdAt: log.createdAt };
  },

  async getLatest(agreementId: string, actorId: string, actorRole: UserRole) {
    const log = await prisma.auditLog.findFirst({
      where: {
        entityType: 'LEGAL_SALE_AGREEMENT',
        entityId: agreementId,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!log) throw ApiError.notFound('Sale agreement not found');

    const m = (log.metadata ?? {}) as Record<string, unknown>;
    const authorized =
      LEGAL_STAFF.has(actorRole) || m.buyerId === actorId || m.sellerId === actorId;
    if (!authorized) {
      throw ApiError.forbidden('You are not authorized to access this sale agreement');
    }

    return { ...m, updatedBy: log.actorId, updatedAt: log.createdAt };
  },

  async updateStatus(
    agreementId: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateSaleAgreementStatusInput,
    httpRequestId?: string,
  ) {
    const current = await this.getLatest(agreementId, actorId, actorRole);
    const fromStatus = String(current.status);
    const allowed = ALLOWED_TRANSITIONS[fromStatus] ?? [];
    if (!allowed.includes(input.status)) {
      throw ApiError.badRequest(
        `Invalid sale agreement transition from ${fromStatus} to ${input.status}`,
      );
    }

    const updated = {
      ...current,
      status: input.status,
      reviewNote: input.reviewNote ?? null,
    };

    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'SALE_AGREEMENT_STATUS_UPDATED',
        entityType: 'LEGAL_SALE_AGREEMENT',
        entityId: agreementId,
        requestId: httpRequestId,
        metadata: updated,
      },
    });

    return { ...updated, updatedBy: actorId, updatedAt: log.createdAt };
  },
};
