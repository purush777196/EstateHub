import crypto from 'node:crypto';
import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const rentalLegalParamsSchema = z.object({
  id: z.string().uuid('Valid rental agreement ID is required'),
});

export const createLegalRentalSchema = z
  .object({
    propertyId: z.string().uuid(),
    tenantId: z.string().uuid(),
    ownerId: z.string().uuid(),
    monthlyRentPaise: z.number().int().positive(),
    securityDepositPaise: z.number().int().min(0),
    startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    termsSummary: z.string().trim().min(10).max(5000),
  })
  .strict()
  .refine((d) => d.endDate > d.startDate, {
    message: 'endDate must be after startDate',
    path: ['endDate'],
  });

export const updateLegalRentalStatusSchema = z
  .object({
    status: z.enum(['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'ACTIVE', 'TERMINATED']),
    reviewNote: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CreateLegalRentalInput = z.infer<typeof createLegalRentalSchema>;
export type UpdateLegalRentalStatusInput = z.infer<typeof updateLegalRentalStatusSchema>;

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['IN_REVIEW', 'TERMINATED'],
  IN_REVIEW: ['CHANGES_REQUESTED', 'APPROVED', 'TERMINATED'],
  CHANGES_REQUESTED: ['IN_REVIEW', 'TERMINATED'],
  APPROVED: ['ACTIVE', 'TERMINATED'],
  ACTIVE: ['TERMINATED'],
  TERMINATED: [],
};

const LEGAL_STAFF = new Set<UserRole>(['LEGAL_OFFICER', 'SUPER_ADMIN']);

export const legalRentalAgreementService = {
  async createDraft(
    actorId: string,
    actorRole: UserRole,
    input: CreateLegalRentalInput,
    httpRequestId?: string,
  ) {
    const property = await prisma.property.findUnique({
      where: { id: input.propertyId },
      select: { id: true, ownerId: true, title: true },
    });
    if (!property) throw ApiError.notFound('Property not found');

    if (property.ownerId !== input.ownerId && actorRole !== 'SUPER_ADMIN') {
      throw ApiError.badRequest('ownerId does not match the property owner record');
    }

    const agreementId = crypto.randomUUID();
    const data = {
      agreementId,
      propertyId: input.propertyId,
      propertyTitle: property.title,
      tenantId: input.tenantId,
      ownerId: input.ownerId,
      monthlyRentPaise: input.monthlyRentPaise,
      monthlyRentInr: Number((input.monthlyRentPaise / 100).toFixed(2)),
      securityDepositPaise: input.securityDepositPaise,
      securityDepositInr: Number((input.securityDepositPaise / 100).toFixed(2)),
      startDate: input.startDate,
      endDate: input.endDate,
      termsSummary: input.termsSummary,
      status: 'DRAFT',
    };

    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_RENTAL_AGREEMENT_CREATED',
        entityType: 'LEGAL_RENTAL_AGREEMENT',
        entityId: agreementId,
        requestId: httpRequestId,
        metadata: data,
      },
    });

    return { ...data, createdBy: actorId, createdAt: log.createdAt };
  },

  async getLatest(agreementId: string, actorId: string, actorRole: UserRole) {
    const log = await prisma.auditLog.findFirst({
      where: { entityType: 'LEGAL_RENTAL_AGREEMENT', entityId: agreementId },
      orderBy: { createdAt: 'desc' },
    });
    if (!log) throw ApiError.notFound('Rental agreement not found');

    const m = (log.metadata ?? {}) as Record<string, unknown>;
    if (!LEGAL_STAFF.has(actorRole) && m.tenantId !== actorId && m.ownerId !== actorId) {
      throw ApiError.forbidden('You are not authorized to access this rental agreement');
    }
    return { ...m, updatedBy: log.actorId, updatedAt: log.createdAt };
  },

  async updateStatus(
    agreementId: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateLegalRentalStatusInput,
    httpRequestId?: string,
  ) {
    const current = await this.getLatest(agreementId, actorId, actorRole);
    const fromStatus = String(current.status);
    if (!(ALLOWED_TRANSITIONS[fromStatus] ?? []).includes(input.status)) {
      throw ApiError.badRequest(
        `Invalid rental agreement transition from ${fromStatus} to ${input.status}`,
      );
    }

    const updated = { ...current, status: input.status, reviewNote: input.reviewNote ?? null };
    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_RENTAL_AGREEMENT_STATUS_UPDATED',
        entityType: 'LEGAL_RENTAL_AGREEMENT',
        entityId: agreementId,
        requestId: httpRequestId,
        metadata: updated,
      },
    });
    return { ...updated, updatedBy: actorId, updatedAt: log.createdAt };
  },
};
