import crypto from 'node:crypto';
import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const createLegalDocumentSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    category: z.enum([
      'SALE_AGREEMENT',
      'RENTAL_AGREEMENT',
      'TITLE_REPORT',
      'NOC',
      'POWER_OF_ATTORNEY',
      'COMPLIANCE_CERTIFICATE',
      'DISPUTE_FILING',
      'OTHER',
    ]),
    propertyId: z.string().uuid().optional(),
    ownerId: z.string().uuid().optional(),
    agreementId: z.string().uuid().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const legalDocumentParamsSchema = z.object({
  id: z.string().uuid('Valid legal document ID is required'),
});

export type CreateLegalDocumentInput = z.infer<typeof createLegalDocumentSchema>;

const LEGAL_STAFF = new Set<UserRole>(['LEGAL_OFFICER', 'SUPER_ADMIN']);

export const legalDocumentRepoService = {
  async createDocument(
    actorId: string,
    actorRole: UserRole,
    input: CreateLegalDocumentInput,
    httpRequestId?: string,
  ) {
    const docId = crypto.randomUUID();
    const record = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_DOCUMENT_CATALOGED',
        entityType: 'LEGAL_DOCUMENT',
        entityId: docId,
        requestId: httpRequestId,
        metadata: {
          docId,
          ...input,
          ownerId: input.ownerId ?? actorId,
          isPrivate: true,
          currentVersion: 1,
        },
      },
    });

    return {
      ...(record.metadata as Record<string, unknown>),
      createdBy: actorId,
      createdAt: record.createdAt,
    };
  },

  async listDocuments(actorId: string, actorRole: UserRole, propertyId?: string) {
    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: 'LEGAL_DOCUMENT',
        action: 'LEGAL_DOCUMENT_CATALOGED',
      },
      orderBy: { createdAt: 'desc' },
    });

    return logs
      .filter((l) => {
        const m = (l.metadata ?? {}) as Record<string, unknown>;
        const canView = LEGAL_STAFF.has(actorRole) || m.ownerId === actorId || l.actorId === actorId;
        if (!canView) return false;
        if (propertyId && m.propertyId !== propertyId) return false;
        return true;
      })
      .map((l) => ({
        ...(l.metadata as Record<string, unknown>),
        createdBy: l.actorId,
        createdAt: l.createdAt,
      }));
  },

  async getById(docId: string, actorId: string, actorRole: UserRole) {
    const log = await prisma.auditLog.findFirst({
      where: {
        entityType: 'LEGAL_DOCUMENT',
        entityId: docId,
        action: 'LEGAL_DOCUMENT_CATALOGED',
      },
    });
    if (!log) throw ApiError.notFound('Legal document not found');

    const m = (log.metadata ?? {}) as Record<string, unknown>;
    if (!LEGAL_STAFF.has(actorRole) && m.ownerId !== actorId && log.actorId !== actorId) {
      throw ApiError.forbidden('You do not have access to this private legal document');
    }

    return {
      ...m,
      createdBy: log.actorId,
      createdAt: log.createdAt,
    };
  },
};
