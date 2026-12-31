import crypto from 'node:crypto';
import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { legalDocumentRepoService } from './legalDocumentRepo.service.js';

export const versionParamsSchema = z.object({
  id: z.string().uuid('Valid legal document ID is required'),
});

export const createVersionSchema = z
  .object({
    changeSummary: z.string().trim().min(3, 'Change summary is required').max(300),
    contentSnapshot: z.string().trim().min(1).max(20000),
  })
  .strict();

export type CreateVersionInput = z.infer<typeof createVersionSchema>;

export const legalDocumentVersionService = {
  async appendVersion(
    docId: string,
    actorId: string,
    actorRole: UserRole,
    input: CreateVersionInput,
    httpRequestId?: string,
  ) {
    await legalDocumentRepoService.getById(docId, actorId, actorRole);

    const count = await prisma.auditLog.count({
      where: {
        entityType: 'LEGAL_DOCUMENT_VERSION',
        entityId: docId,
        action: 'LEGAL_DOCUMENT_VERSION_CREATED',
      },
    });

    const versionNumber = count + 1;
    const sha256 = crypto.createHash('sha256').update(input.contentSnapshot).digest('hex');

    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_DOCUMENT_VERSION_CREATED',
        entityType: 'LEGAL_DOCUMENT_VERSION',
        entityId: docId,
        requestId: httpRequestId,
        metadata: {
          docId,
          versionNumber,
          changeSummary: input.changeSummary,
          contentSnapshot: input.contentSnapshot,
          sha256,
          immutable: true,
        },
      },
    });

    return {
      versionId: log.id,
      docId,
      versionNumber,
      changeSummary: input.changeSummary,
      sha256,
      immutable: true,
      authorId: actorId,
      authorRole: actorRole,
      createdAt: log.createdAt,
    };
  },

  async listVersions(docId: string, actorId: string, actorRole: UserRole) {
    await legalDocumentRepoService.getById(docId, actorId, actorRole);
    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: 'LEGAL_DOCUMENT_VERSION',
        entityId: docId,
        action: 'LEGAL_DOCUMENT_VERSION_CREATED',
      },
      orderBy: { createdAt: 'desc' },
    });

    return logs.map((l) => {
      const m = (l.metadata ?? {}) as Record<string, unknown>;
      return {
        versionId: l.id,
        versionNumber: m.versionNumber,
        changeSummary: m.changeSummary,
        sha256: m.sha256,
        immutable: true,
        authorId: l.actorId,
        authorRole: l.actorRole,
        createdAt: l.createdAt,
      };
    });
  },

  rejectMutation(): never {
    throw ApiError.forbidden('Document revisions are immutable and cannot be modified or deleted');
  },
};
