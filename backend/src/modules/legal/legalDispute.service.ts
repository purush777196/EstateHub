import crypto from 'node:crypto';
import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const disputeParamsSchema = z.object({
  id: z.string().uuid('Valid dispute case ID is required'),
});

export const createDisputeSchema = z
  .object({
    title: z.string().trim().min(5).max(200),
    description: z.string().trim().min(10).max(3000),
    category: z.enum(['TITLE', 'PAYMENT', 'LEASE', 'POSSESSION', 'COMPLIANCE', 'OTHER']),
    propertyId: z.string().uuid().optional(),
    agreementId: z.string().uuid().optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  })
  .strict();

export const transitionDisputeSchema = z
  .object({
    status: z.enum(['OPEN', 'UNDER_REVIEW', 'ESCALATED', 'RESOLVED', 'CLOSED']),
    reviewerId: z.string().uuid().optional(),
    note: z.string().trim().min(3).max(1000).optional(),
    resolutionSummary: z.string().trim().min(10).max(2000).optional(),
  })
  .strict()
  .refine(
    (d) =>
      (d.status !== 'RESOLVED' && d.status !== 'CLOSED') ||
      Boolean(d.resolutionSummary && d.resolutionSummary.length >= 10),
    {
      message: 'resolutionSummary (min 10 chars) is required to resolve or close a dispute',
      path: ['resolutionSummary'],
    },
  );

export type CreateDisputeInput = z.infer<typeof createDisputeSchema>;
export type TransitionDisputeInput = z.infer<typeof transitionDisputeSchema>;

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  OPEN: ['UNDER_REVIEW', 'ESCALATED'],
  UNDER_REVIEW: ['ESCALATED', 'RESOLVED'],
  ESCALATED: ['UNDER_REVIEW', 'RESOLVED'],
  RESOLVED: ['CLOSED', 'UNDER_REVIEW'],
  CLOSED: [],
};

export const legalDisputeService = {
  async createCase(
    actorId: string,
    actorRole: UserRole,
    input: CreateDisputeInput,
    httpRequestId?: string,
  ) {
    const disputeId = crypto.randomUUID();
    const caseNumber = `DSP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const data = {
      disputeId,
      caseNumber,
      ...input,
      status: 'OPEN',
      reviewerId: null,
      resolutionSummary: null,
    };

    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_DISPUTE_CREATED',
        entityType: 'LEGAL_DISPUTE',
        entityId: disputeId,
        requestId: httpRequestId,
        metadata: data,
      },
    });

    return { ...data, createdBy: actorId, createdAt: log.createdAt };
  },

  async getLatest(disputeId: string) {
    const log = await prisma.auditLog.findFirst({
      where: { entityType: 'LEGAL_DISPUTE', entityId: disputeId },
      orderBy: { createdAt: 'desc' },
    });
    if (!log) throw ApiError.notFound('Legal dispute case not found');
    return {
      ...(log.metadata as Record<string, unknown>),
      updatedBy: log.actorId,
      updatedAt: log.createdAt,
    };
  },

  async transition(
    disputeId: string,
    actorId: string,
    actorRole: UserRole,
    input: TransitionDisputeInput,
    httpRequestId?: string,
  ) {
    const current = await this.getLatest(disputeId);
    const fromStatus = String(current.status);
    if (input.status !== fromStatus && !(ALLOWED_TRANSITIONS[fromStatus] ?? []).includes(input.status)) {
      throw ApiError.badRequest(
        `Invalid dispute transition from ${fromStatus} to ${input.status}`,
      );
    }

    const updated = {
      ...current,
      status: input.status,
      ...(input.reviewerId ? { reviewerId: input.reviewerId } : {}),
      ...(input.note ? { lastNote: input.note } : {}),
      ...(input.resolutionSummary ? { resolutionSummary: input.resolutionSummary } : {}),
    };

    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_DISPUTE_UPDATED',
        entityType: 'LEGAL_DISPUTE',
        entityId: disputeId,
        requestId: httpRequestId,
        metadata: updated,
      },
    });

    return { ...updated, updatedBy: actorId, updatedAt: log.createdAt };
  },
};
