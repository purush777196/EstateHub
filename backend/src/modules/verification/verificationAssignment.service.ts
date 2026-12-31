import { VerificationPriority, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const assignmentParamsSchema = z.object({
  id: z.string().uuid('Valid verification request ID is required'),
});

export const assignOfficerSchema = z
  .object({
    officerId: z.string().uuid('Valid officer ID is required'),
    priority: z.nativeEnum(VerificationPriority).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const updatePrioritySchema = z
  .object({
    priority: z.nativeEnum(VerificationPriority),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export type AssignOfficerInput = z.infer<typeof assignOfficerSchema>;
export type UpdatePriorityInput = z.infer<typeof updatePrioritySchema>;

export const verificationAssignmentService = {
  async assignOfficer(
    id: string,
    actorId: string,
    actorRole: UserRole,
    input: AssignOfficerInput,
    requestId?: string,
  ) {
    const record = await prisma.verificationRequest.findUnique({
      where: { id },
      select: { id: true, assignedOfficerId: true, priority: true, status: true },
    });

    if (!record) {
      throw ApiError.notFound('Verification request not found');
    }

    if (
      actorRole !== 'SUPER_ADMIN' &&
      record.assignedOfficerId &&
      record.assignedOfficerId !== actorId
    ) {
      throw ApiError.forbidden('Only admins can reassign a request assigned to another officer');
    }

    if (actorRole !== 'SUPER_ADMIN' && input.officerId !== actorId) {
      throw ApiError.forbidden('Officers may only self-assign unassigned requests');
    }

    const officer = await prisma.user.findUnique({
      where: { id: input.officerId },
      select: { id: true, role: true, status: true },
    });

    if (!officer || officer.role !== 'VERIFICATION_OFFICER' || officer.status !== 'ACTIVE') {
      throw ApiError.badRequest('Target user must be an active verification officer');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.verificationRequest.update({
        where: { id },
        data: {
          assignedOfficerId: input.officerId,
          ...(input.priority ? { priority: input.priority } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'VERIFICATION_OFFICER_ASSIGNED',
          entityType: 'VERIFICATION_REQUEST',
          entityId: id,
          requestId,
          metadata: {
            previousOfficerId: record.assignedOfficerId,
            newOfficerId: input.officerId,
            previousPriority: record.priority,
            newPriority: input.priority ?? record.priority,
            reason: input.reason ?? null,
          },
        },
      });

      return updated;
    });
  },

  async updatePriority(
    id: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdatePriorityInput,
    requestId?: string,
  ) {
    const record = await prisma.verificationRequest.findUnique({
      where: { id },
      select: { id: true, priority: true },
    });

    if (!record) {
      throw ApiError.notFound('Verification request not found');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.verificationRequest.update({
        where: { id },
        data: { priority: input.priority },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'VERIFICATION_PRIORITY_UPDATED',
          entityType: 'VERIFICATION_REQUEST',
          entityId: id,
          requestId,
          metadata: {
            previousPriority: record.priority,
            newPriority: input.priority,
            reason: input.reason ?? null,
          },
        },
      });

      return updated;
    });
  },

  async getAssignmentHistory(id: string) {
    const record = await prisma.verificationRequest.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!record) {
      throw ApiError.notFound('Verification request not found');
    }

    return prisma.auditLog.findMany({
      where: {
        entityType: 'VERIFICATION_REQUEST',
        entityId: id,
        action: { in: ['VERIFICATION_OFFICER_ASSIGNED', 'VERIFICATION_PRIORITY_UPDATED'] },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        actorId: true,
        actorRole: true,
        action: true,
        metadata: true,
        createdAt: true,
      },
    });
  },
};
