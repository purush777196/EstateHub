import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const checklistParamsSchema = z.object({
  id: z.string().uuid('Valid verification request ID is required'),
});

export const checklistItemSchema = z
  .object({
    key: z.enum([
      'SALE_DEED',
      'TITLE_DEED',
      'TAX_RECEIPT',
      'ENCUMBRANCE_CERTIFICATE',
      'RERA_CERTIFICATE',
      'IDENTITY_PROOF',
    ]),
    status: z.enum(['VERIFIED', 'MISSING', 'REJECTED', 'NOT_APPLICABLE']),
    missingReason: z.string().trim().max(300).optional(),
    note: z.string().trim().max(300).optional(),
  })
  .refine(
    (item) =>
      (item.status !== 'MISSING' && item.status !== 'REJECTED') ||
      Boolean(item.missingReason && item.missingReason.length >= 3),
    {
      message: 'missingReason (min 3 chars) is required when item status is MISSING or REJECTED',
      path: ['missingReason'],
    },
  );

export const saveChecklistSchema = z
  .object({
    items: z.array(checklistItemSchema).min(1, 'At least one checklist item is required').max(20),
    reviewerSummary: z.string().trim().max(500).optional(),
  })
  .strict();

export type SaveChecklistInput = z.infer<typeof saveChecklistSchema>;

export const verificationChecklistService = {
  async saveChecklist(
    verificationRequestId: string,
    actorId: string,
    actorRole: UserRole,
    input: SaveChecklistInput,
    httpRequestId?: string,
  ) {
    const req = await prisma.verificationRequest.findUnique({
      where: { id: verificationRequestId },
      select: { id: true },
    });
    if (!req) throw ApiError.notFound('Verification request not found');

    const missingItems = input.items.filter(
      (i) => i.status === 'MISSING' || i.status === 'REJECTED',
    );
    const isComplete = missingItems.length === 0;

    const record = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'VERIFICATION_CHECKLIST_SAVED',
        entityType: 'VERIFICATION_CHECKLIST',
        entityId: verificationRequestId,
        requestId: httpRequestId,
        metadata: {
          items: input.items,
          reviewerSummary: input.reviewerSummary ?? null,
          isComplete,
          missingCount: missingItems.length,
        },
      },
    });

    return {
      verificationRequestId,
      items: input.items,
      reviewerSummary: input.reviewerSummary ?? null,
      isComplete,
      missingCount: missingItems.length,
      readyForDecision: true,
      updatedBy: actorId,
      updatedAt: record.createdAt,
    };
  },

  async getLatestChecklist(verificationRequestId: string) {
    const req = await prisma.verificationRequest.findUnique({
      where: { id: verificationRequestId },
      select: { id: true },
    });
    if (!req) throw ApiError.notFound('Verification request not found');

    const latest = await prisma.auditLog.findFirst({
      where: {
        entityType: 'VERIFICATION_CHECKLIST',
        entityId: verificationRequestId,
        action: 'VERIFICATION_CHECKLIST_SAVED',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!latest) {
      return {
        verificationRequestId,
        items: [],
        reviewerSummary: null,
        isComplete: false,
        missingCount: 0,
        readyForDecision: false,
        updatedBy: null,
        updatedAt: null,
      };
    }

    const m = (latest.metadata ?? {}) as Record<string, unknown>;
    return {
      verificationRequestId,
      items: (m.items as unknown[]) ?? [],
      reviewerSummary: (m.reviewerSummary as string | null) ?? null,
      isComplete: Boolean(m.isComplete),
      missingCount: Number(m.missingCount ?? 0),
      readyForDecision: true,
      updatedBy: latest.actorId,
      updatedAt: latest.createdAt,
    };
  },

  async assertChecklistReady(verificationRequestId: string) {
    const checklist = await this.getLatestChecklist(verificationRequestId);
    if (!checklist.readyForDecision) {
      throw ApiError.badRequest(
        'Document completeness checklist must be saved before recording a verification decision',
      );
    }
    return checklist;
  },
};
