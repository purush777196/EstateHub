import { VerificationStatus, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { verificationChecklistService } from './verificationChecklist.service.js';

export const decisionParamsSchema = z.object({
  id: z.string().uuid('Valid verification request ID is required'),
});

export const recordDecisionSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED', 'DOCUMENTS_REQUIRED']),
    reason: z.string().trim().min(10, 'Decision reason must be at least 10 characters').max(1000),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export type RecordDecisionInput = z.infer<typeof recordDecisionSchema>;

const TERMINAL_STATUSES = new Set<VerificationStatus>([
  VerificationStatus.APPROVED,
  VerificationStatus.REJECTED,
  VerificationStatus.CANCELLED,
]);

export const verificationDecisionService = {
  async recordDecision(
    verificationRequestId: string,
    actorId: string,
    actorRole: UserRole,
    input: RecordDecisionInput,
    httpRequestId?: string,
  ) {
    const req = await prisma.verificationRequest.findUnique({
      where: { id: verificationRequestId },
      select: { id: true, propertyId: true, assignedOfficerId: true, status: true },
    });
    if (!req) throw ApiError.notFound('Verification request not found');

    if (TERMINAL_STATUSES.has(req.status)) {
      throw ApiError.badRequest(`Request is already finalized with status ${req.status}`);
    }

    if (actorRole !== 'SUPER_ADMIN' && req.assignedOfficerId !== actorId) {
      throw ApiError.forbidden('Only the assigned verification officer or admin can record a decision');
    }

    const checklist = await verificationChecklistService.assertChecklistReady(verificationRequestId);
    if (input.decision === 'APPROVED' && !checklist.isComplete) {
      throw ApiError.badRequest(
        'Cannot approve verification while checklist has missing or rejected documents',
      );
    }

    const nextStatus =
      input.decision === 'APPROVED'
        ? VerificationStatus.APPROVED
        : input.decision === 'REJECTED'
          ? VerificationStatus.REJECTED
          : VerificationStatus.DOCUMENTS_REQUIRED;

    const isFinal = nextStatus === VerificationStatus.APPROVED || nextStatus === VerificationStatus.REJECTED;
    const disclaimer =
      'Internal platform document review only; this decision does not certify official legal title ownership.';

    return prisma.$transaction(async (tx) => {
      const updated = await tx.verificationRequest.update({
        where: { id: verificationRequestId },
        data: {
          status: nextStatus,
          notes: input.reason,
          ...(isFinal ? { decidedAt: new Date() } : {}),
        },
      });

      if (nextStatus === VerificationStatus.APPROVED) {
        await tx.property.update({
          where: { id: req.propertyId },
          data: { isVerified: true },
        });
      }

      const log = await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'VERIFICATION_DECISION_RECORDED',
          entityType: 'VERIFICATION_DECISION',
          entityId: verificationRequestId,
          requestId: httpRequestId,
          metadata: {
            propertyId: req.propertyId,
            previousStatus: req.status,
            decision: nextStatus,
            reason: input.reason,
            notes: input.notes ?? null,
            checklistComplete: checklist.isComplete,
            officialTitleVerified: false,
            disclaimer,
          },
        },
      });

      return {
        verificationRequestId,
        propertyId: req.propertyId,
        status: updated.status,
        reason: input.reason,
        decidedBy: actorId,
        decidedAt: log.createdAt,
        officialTitleVerified: false,
        disclaimer,
      };
    });
  },
};
