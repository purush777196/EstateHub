import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const reraParamsSchema = z.object({
  id: z.string().uuid('Valid verification request ID is required'),
});

export const saveReraSchema = z
  .object({
    reraNumber: z.string().trim().min(3).max(100),
    stateAuthority: z.string().trim().min(2).max(120),
    projectName: z.string().trim().min(2).max(200).optional(),
    source: z.enum(['OWNER_DECLARATION', 'UPLOADED_CERTIFICATE', 'PUBLIC_PORTAL_NOTE']),
    claimStatus: z
      .enum(['UNVERIFIED_DECLARATION', 'DOCUMENT_MATCHED', 'MISMATCH_FOUND', 'NOT_APPLICABLE'])
      .default('UNVERIFIED_DECLARATION'),
    sourceUrl: z.string().trim().url().max(400).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export type SaveReraInput = z.infer<typeof saveReraSchema>;

export const verificationReraService = {
  async saveReraInfo(
    verificationRequestId: string,
    actorId: string,
    actorRole: UserRole,
    input: SaveReraInput,
    httpRequestId?: string,
  ) {
    const req = await prisma.verificationRequest.findUnique({
      where: { id: verificationRequestId },
      select: { id: true, propertyId: true },
    });
    if (!req) throw ApiError.notFound('Verification request not found');

    // Never assert official government registry verification from declared details alone.
    const isUnverifiedClaim = input.source === 'OWNER_DECLARATION' || input.claimStatus === 'UNVERIFIED_DECLARATION';

    return prisma.$transaction(async (tx) => {
      await tx.property.update({
        where: { id: req.propertyId },
        data: { reraNumber: input.reraNumber },
      });

      const log = await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'PROPERTY_RERA_RECORDED',
          entityType: 'PROPERTY_RERA',
          entityId: verificationRequestId,
          requestId: httpRequestId,
          metadata: {
            propertyId: req.propertyId,
            ...input,
            isUnverifiedClaim,
            officialRegistryVerified: false,
          },
        },
      });

      return {
        verificationRequestId,
        propertyId: req.propertyId,
        ...input,
        isUnverifiedClaim,
        officialRegistryVerified: false,
        disclaimer:
          'Recorded from declared/supporting sources only; does not constitute live official RERA registry verification.',
        recordedBy: actorId,
        recordedAt: log.createdAt,
      };
    });
  },

  async getLatestReraInfo(verificationRequestId: string) {
    const req = await prisma.verificationRequest.findUnique({
      where: { id: verificationRequestId },
      select: { id: true, propertyId: true, property: { select: { reraNumber: true } } },
    });
    if (!req) throw ApiError.notFound('Verification request not found');

    const latest = await prisma.auditLog.findFirst({
      where: {
        entityType: 'PROPERTY_RERA',
        entityId: verificationRequestId,
        action: 'PROPERTY_RERA_RECORDED',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!latest) {
      return {
        verificationRequestId,
        propertyId: req.propertyId,
        reraNumber: req.property.reraNumber,
        claimStatus: 'UNVERIFIED_DECLARATION',
        isUnverifiedClaim: true,
        officialRegistryVerified: false,
        disclaimer:
          'Recorded from declared/supporting sources only; does not constitute live official RERA registry verification.',
      };
    }

    return {
      verificationRequestId,
      ...(latest.metadata as Record<string, unknown>),
      officialRegistryVerified: false,
      disclaimer:
        'Recorded from declared/supporting sources only; does not constitute live official RERA registry verification.',
      recordedBy: latest.actorId,
      recordedAt: latest.createdAt,
    };
  },
};
