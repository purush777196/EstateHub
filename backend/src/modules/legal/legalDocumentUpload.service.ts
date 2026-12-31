import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { legalDocumentRepoService } from './legalDocumentRepo.service.js';

export const ALLOWED_LEGAL_MIMES = new Map<string, string>([
  ['application/pdf', '.pdf'],
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.docx',
  ],
]);

export const MAX_LEGAL_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const PRIVATE_LEGAL_DIR = path.resolve(process.cwd(), 'private_uploads', 'legal');

export const legalUploadParamsSchema = z.object({
  id: z.string().uuid('Valid legal document ID is required'),
});

export const legalDocumentUploadService = {
  async uploadFile(
    docId: string,
    actorId: string,
    actorRole: UserRole,
    file: Express.Multer.File | undefined,
    httpRequestId?: string,
  ) {
    await legalDocumentRepoService.getById(docId, actorId, actorRole);

    if (!file) throw ApiError.badRequest('File is required');
    const ext = ALLOWED_LEGAL_MIMES.get(file.mimetype);
    if (!ext) {
      throw ApiError.badRequest('Unsupported file type. Allowed: PDF, DOCX, JPEG, PNG');
    }
    if (file.size <= 0 || file.size > MAX_LEGAL_FILE_BYTES) {
      throw ApiError.badRequest('File size must be between 1 byte and 10 MB');
    }

    const fileId = crypto.randomUUID();
    const storedName = `${fileId}${ext}`;
    const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

    await fs.mkdir(PRIVATE_LEGAL_DIR, { recursive: true });
    await fs.writeFile(path.join(PRIVATE_LEGAL_DIR, storedName), file.buffer);

    const record = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_DOCUMENT_FILE_UPLOADED',
        entityType: 'LEGAL_DOCUMENT_FILE',
        entityId: docId,
        requestId: httpRequestId,
        metadata: {
          fileId,
          docId,
          originalName: path.basename(file.originalname).slice(0, 120),
          mimeType: file.mimetype,
          sizeBytes: file.size,
          storedName,
          sha256,
          private: true,
        },
      },
    });

    return {
      fileId,
      docId,
      originalName: path.basename(file.originalname).slice(0, 120),
      mimeType: file.mimetype,
      sizeBytes: file.size,
      sha256,
      private: true,
      uploadedAt: record.createdAt,
    };
  },

  async getLatestFile(docId: string, actorId: string, actorRole: UserRole) {
    await legalDocumentRepoService.getById(docId, actorId, actorRole);
    const log = await prisma.auditLog.findFirst({
      where: {
        entityType: 'LEGAL_DOCUMENT_FILE',
        entityId: docId,
        action: 'LEGAL_DOCUMENT_FILE_UPLOADED',
      },
      orderBy: { createdAt: 'desc' },
    });
    const m = (log?.metadata ?? {}) as Record<string, unknown>;
    if (!log || typeof m.storedName !== 'string') {
      throw ApiError.notFound('No uploaded file found for this legal document');
    }
    return {
      fullPath: path.join(PRIVATE_LEGAL_DIR, path.basename(m.storedName)),
      mimeType: String(m.mimeType),
      originalName: String(m.originalName),
    };
  },
};
