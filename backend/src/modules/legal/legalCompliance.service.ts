import type { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const complianceParamsSchema = z.object({
  propertyId: z.string().uuid('Valid property ID is required'),
});

export const complianceItemSchema = z
  .object({
    requirement: z.enum([
      'BUILDING_PLAN_APPROVAL',
      'OCCUPANCY_CERTIFICATE',
      'ENCUMBRANCE_SEARCH',
      'PROPERTY_TAX_CLEARANCE',
      'SOCIETY_NOC',
      'RERA_DISCLOSURE',
      'LAND_USE_CERTIFICATE',
    ]),
    reviewStatus: z.enum(['EVIDENCE_SUBMITTED', 'REVIEWED', 'MISSING', 'NOT_APPLICABLE']),
    evidenceDocumentId: z.string().uuid().optional(),
    note: z.string().trim().max(400).optional(),
  })
  .strict();

export const saveComplianceSchema = z
  .object({
    items: z.array(complianceItemSchema).min(1).max(20),
    summary: z.string().trim().max(500).optional(),
  })
  .strict();

export type SaveComplianceInput = z.infer<typeof saveComplianceSchema>;

const DISCLAIMER =
  'Internal evidence tracking checklist only; this record does not assert legal validity, title guarantee, or regulatory certification.';

export const legalComplianceService = {
  async saveChecklist(
    propertyId: string,
    actorId: string,
    actorRole: UserRole,
    input: SaveComplianceInput,
    httpRequestId?: string,
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      select: { id: true },
    });
    if (!property) throw ApiError.notFound('Property not found');

    const missingCount = input.items.filter((i) => i.reviewStatus === 'MISSING').length;
    const data = {
      propertyId,
      items: input.items,
      summary: input.summary ?? null,
      missingCount,
      assertsLegalValidity: false,
      disclaimer: DISCLAIMER,
    };

    const log = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: 'LEGAL_COMPLIANCE_SAVED',
        entityType: 'LEGAL_COMPLIANCE_CHECKLIST',
        entityId: propertyId,
        requestId: httpRequestId,
        metadata: data,
      },
    });

    return { ...data, reviewedBy: actorId, updatedAt: log.createdAt };
  },

  async getLatest(propertyId: string) {
    const log = await prisma.auditLog.findFirst({
      where: {
        entityType: 'LEGAL_COMPLIANCE_CHECKLIST',
        entityId: propertyId,
        action: 'LEGAL_COMPLIANCE_SAVED',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!log) {
      return {
        propertyId,
        items: [],
        missingCount: 0,
        assertsLegalValidity: false,
        disclaimer: DISCLAIMER,
      };
    }

    return {
      ...(log.metadata as Record<string, unknown>),
      assertsLegalValidity: false,
      disclaimer: DISCLAIMER,
      reviewedBy: log.actorId,
      updatedAt: log.createdAt,
    };
  },
};
