import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const ALLOWED_DOC_MIMES = new Map<string, string>([
  ['application/pdf', '.pdf'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
]);

export const MAX_DOC_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const PRIVATE_DOC_DIR = path.resolve(process.cwd(), 'private_uploads', 'verification');

export const documentParamsSchema = z.object({
  id: z.string().uuid('Valid verification request ID is required'),
});

export const documentDownloadParamsSchema = z.object({
  id: z.string().uuid('Valid verification request ID is required'),
  docId: z.string().uuid('Valid document ID is required'),
});

export const documentMetaSchema = z
  .object({
    documentType: z.enum([
      'SALE_DEED',
      'TITLE_DEED',
      'TAX_RECEIPT',
      'ENCUMBRANCE_CERTIFICATE',
      'RERA_CERTIFICATE',
      'IDENTITY_PROOF',
      'OTHER',
    ]),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

export type DocumentMetaInput = z.infer<typeof documentMetaSchema>;

const STAFF_ROLES = new Set<UserRole>(['VERIFICATION_OFFICER', 'SUPER_ADMIN']);

async function assertAccess(requestId: string, actorId: string, actorRole: UserRole) {
  const req = await prisma.verificationRequest.findUnique({
    where: { id: requestId },
    select: { id: true, requesterId: true, assignedOfficerId: true },
  });
  if (!req) throw ApiError.notFound('Verification request not found');
  const allowed =
    STAFF_ROLES.has(actorRole) || req.requesterId === actorId;
  if (!allowed) throw ApiError.forbidden('You are not authorized to access these private documents');
  return req;
}

export const verificationDocumentService = {
  async uploadDocument(
    verificationRequestId: string,
    actorId: string,
    actorRole: UserRole,
    file: Express.Multer.File | undefined,
    meta: DocumentMetaInput,
    httpRequestId?: string,
  ) {
    await assertAccess(verificationRequestId, actorId, actorRole);

    if (!file) throw ApiError.badRequest('Document file is required');
    const ext = ALLOWED_DOC_MIMES.get(file.mimetype);
    if (!ext) {
      throw ApiError.badRequest('Unsupported file type. Allowed: PDF, JPEG, PNG');
    }
    if (file.size <= 0 || file.size > MAX_DOC_SIZE_BYTES) {
      throw ApiError.badRequest('File size must be between 1 byte and 5 MB');
    }

    const docId = crypto.randomUUID();
    const safeName = `${docId}${ext}`;
    await fs.mkdir(PRIVATE_DOC_DIR, { recursive: true });
    await fs.writeFile(path.join(PRIVATE_DOC_DIR, safeName), file.buffer);

    const record = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'VERIFICATION_DOCUMENT_UPLOADED',
        entityType: 'VERIFICATION_DOCUMENT',
        entityId: docId,
        requestId: httpRequestId,
        metadata: {
          verificationRequestId,
          documentType: meta.documentType,
          originalName: path.basename(file.originalname).slice(0, 120),
          mimeType: file.mimetype,
          sizeBytes: file.size,
          storedName: safeName,
          notes: meta.notes ?? null,
        },
      },
    });

    return {
      docId,
      verificationRequestId,
      documentType: meta.documentType,
      originalName: path.basename(file.originalname).slice(0, 120),
      mimeType: file.mimetype,
      sizeBytes: file.size,
      uploadedAt: record.createdAt,
      private: true,
    };
  },

  async listDocuments(verificationRequestId: string, actorId: string, actorRole: UserRole) {
    await assertAccess(verificationRequestId, actorId, actorRole);
    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: 'VERIFICATION_DOCUMENT',
        action: 'VERIFICATION_DOCUMENT_UPLOADED',
      },
      orderBy: { createdAt: 'desc' },
    });

    return logs
      .filter((l) => {
        const m = l.metadata as Record<string, unknown> | null;
        return m?.verificationRequestId === verificationRequestId;
      })
      .map((l) => {
        const m = l.metadata as Record<string, unknown>;
        return {
          docId: l.entityId,
          documentType: m.documentType,
          originalName: m.originalName,
          mimeType: m.mimeType,
          sizeBytes: m.sizeBytes,
          uploadedBy: l.actorId,
          uploadedAt: l.createdAt,
          private: true,
        };
      });
  },

  async getDocumentFile(
    verificationRequestId: string,
    docId: string,
    actorId: string,
    actorRole: UserRole,
  ) {
    await assertAccess(verificationRequestId, actorId, actorRole);
    const log = await prisma.auditLog.findFirst({
      where: {
        entityType: 'VERIFICATION_DOCUMENT',
        entityId: docId,
        action: 'VERIFICATION_DOCUMENT_UPLOADED',
      },
    });
    const m = log?.metadata as Record<string, unknown> | null;
    if (!log || m?.verificationRequestId !== verificationRequestId || typeof m.storedName !== 'string') {
      throw ApiError.notFound('Document not found');
    }
    const safeFile = path.basename(m.storedName);
    const fullPath = path.join(PRIVATE_DOC_DIR, safeFile);
    return {
      fullPath,
      mimeType: String(m.mimeType),
      originalName: String(m.originalName),
    };
  },
};
