import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const legalReviewParamsSchema = z.object({
  id: z.string().uuid('Valid review entity ID is required'),
});

export const assignLegalReviewSchema = z
  .object({
    reviewerId: z.string().uuid('Valid legal officer ID is required'),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const addLegalReviewNoteSchema = z
  .object({
    note: z.string().trim().min(3, 'Review note is required').max(1000),
  })
  .strict();

export type AssignLegalReviewInput = z.infer<typeof assignLegalReviewSchema>;
export type AddLegalReviewNoteInput = z.infer<typeof addLegalReviewNoteSchema>;

export const legalReviewQueueService = {
  async listAssigned(actorId: string, actorRole: UserRole) {
    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: 'LEGAL_REVIEW_ASSIGNMENT',
        action: 'LEGAL_REVIEW_ASSIGNED',
      },
      orderBy: { createdAt: 'desc' },
    });

    const latestByEntity = new Map<string, typeof logs[number]>();
    for (const l of logs) {
      if (!latestByEntity.has(l.entityId)) latestByEntity.set(l.entityId, l);
    }

    return Array.from(latestByEntity.values())
      .filter((l) => {
        if (actorRole === 'SUPER_ADMIN') return true;
        const m = (l.metadata ?? {}) as Record<string, unknown>;
        return m.reviewerId === actorId;
      })
      .map((l) => ({
        entityId: l.entityId,
        ...(l.metadata as Record<string, unknown>),
        assignedBy: l.actorId,
        assignedAt: l.createdAt,
      }));
  },

  async reassign(
    entityId: string,
    actorId: string,
    actorRole: UserRole,
    input: AssignLegalReviewInput,
    httpRequestId?: string,
  ) {
    if (actorRole !== 'SUPER_ADMIN' && input.reviewerId !== actorId) {
      throw ApiError.forbidden('Only admins may reassign reviews to another legal officer');
    }

    const reviewer = await prisma.user.findUnique({
      where: { id: input.reviewerId },
      select: { id: true, role: true, status: true },
    });
    if (!reviewer || reviewer.role !== 'LEGAL_OFFICER' || reviewer.status !== 'ACTIVE') {
      throw ApiError.badRequest('Target reviewer must be an active legal officer');
    }

    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_REVIEW_ASSIGNED',
        entityType: 'LEGAL_REVIEW_ASSIGNMENT',
        entityId,
        requestId: httpRequestId,
        metadata: {
          reviewerId: input.reviewerId,
          note: input.note ?? null,
        },
      },
    });

    return {
      entityId,
      reviewerId: input.reviewerId,
      note: input.note ?? null,
      assignedBy: actorId,
      assignedAt: log.createdAt,
    };
  },

  async addNote(
    entityId: string,
    actorId: string,
    actorRole: UserRole,
    input: AddLegalReviewNoteInput,
    httpRequestId?: string,
  ) {
    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_REVIEW_NOTE_ADDED',
        entityType: 'LEGAL_REVIEW_ASSIGNMENT',
        entityId,
        requestId: httpRequestId,
        metadata: { note: input.note },
      },
    });
    return {
      noteId: log.id,
      entityId,
      note: input.note,
      authorId: actorId,
      createdAt: log.createdAt,
    };
  },
};
