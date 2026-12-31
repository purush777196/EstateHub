import { VerificationStatus, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const inspectionParamsSchema = z.object({
  id: z.string().uuid('Valid verification request ID is required'),
});

export const scheduleInspectionSchema = z
  .object({
    scheduledDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'scheduledDate must be YYYY-MM-DD'),
    timeSlot: z.enum(['09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00']),
    mode: z.enum(['IN_PERSON', 'VIDEO_ASSISTED']).default('IN_PERSON'),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export type ScheduleInspectionInput = z.infer<typeof scheduleInspectionSchema>;

function isPastDate(dateStr: string): boolean {
  const today = new Date().toISOString().slice(0, 10);
  return dateStr < today;
}

export const verificationInspectionService = {
  async scheduleInspection(
    verificationRequestId: string,
    actorId: string,
    actorRole: UserRole,
    input: ScheduleInspectionInput,
    httpRequestId?: string,
  ) {
    if (isPastDate(input.scheduledDate)) {
      throw ApiError.badRequest('Inspection date cannot be in the past');
    }

    const req = await prisma.verificationRequest.findUnique({
      where: { id: verificationRequestId },
      select: { id: true, assignedOfficerId: true, status: true },
    });
    if (!req) throw ApiError.notFound('Verification request not found');

    if (actorRole !== 'SUPER_ADMIN' && req.assignedOfficerId !== actorId) {
      throw ApiError.forbidden('Inspections can only be scheduled for assigned requests');
    }

    const officerId = req.assignedOfficerId ?? actorId;
    const existingLogs = await prisma.auditLog.findMany({
      where: {
        entityType: 'VERIFICATION_INSPECTION',
        action: 'VERIFICATION_INSPECTION_SCHEDULED',
      },
      orderBy: { createdAt: 'desc' },
    });

    const conflict = existingLogs.find((l) => {
      const m = l.metadata as Record<string, unknown> | null;
      return (
        m?.officerId === officerId &&
        m?.scheduledDate === input.scheduledDate &&
        m?.timeSlot === input.timeSlot &&
        m?.verificationRequestId !== verificationRequestId
      );
    });

    if (conflict) {
      throw ApiError.conflict(
        `Officer already has an inspection scheduled on ${input.scheduledDate} (${input.timeSlot})`,
      );
    }

    return prisma.$transaction(async (tx) => {
      await tx.verificationRequest.update({
        where: { id: verificationRequestId },
        data: { status: VerificationStatus.INSPECTION_SCHEDULED },
      });

      const log = await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'VERIFICATION_INSPECTION_SCHEDULED',
          entityType: 'VERIFICATION_INSPECTION',
          entityId: verificationRequestId,
          requestId: httpRequestId,
          metadata: {
            verificationRequestId,
            officerId,
            ...input,
          },
        },
      });

      return {
        verificationRequestId,
        officerId,
        ...input,
        status: VerificationStatus.INSPECTION_SCHEDULED,
        scheduledBy: actorId,
        createdAt: log.createdAt,
      };
    });
  },

  async listInspections(verificationRequestId: string) {
    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: 'VERIFICATION_INSPECTION',
        entityId: verificationRequestId,
        action: 'VERIFICATION_INSPECTION_SCHEDULED',
      },
      orderBy: { createdAt: 'desc' },
    });
    return logs.map((l) => ({
      id: l.id,
      ...(l.metadata as Record<string, unknown>),
      scheduledBy: l.actorId,
      createdAt: l.createdAt,
    }));
  },
};
