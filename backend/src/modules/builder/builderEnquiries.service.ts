import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const enquiryIdParamSchema = z.object({
  id: z.string().uuid('Invalid enquiry ID'),
});

export const enquiryStatusEnum = z.enum(['NEW', 'CONTACTED', 'RESOLVED']);

export const enquiryQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: enquiryStatusEnum.optional(),
}).strict();

export const enquiryUpdateSchema = z.object({
  status: enquiryStatusEnum.optional(),
  followUpDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format').optional(),
  notes: z.string().trim().max(1000).optional(),
}).strict();

interface EnquiryMetadata {
  projectId?: string;
  projectName?: string;
  customerName: string;
  customerContact: string;
  message: string;
  status: z.infer<typeof enquiryStatusEnum>;
  followUpDate?: string;
  notes?: string;
}

export async function listBuilderEnquiries(
  builderId: string,
  query: z.infer<typeof enquiryQuerySchema>,
) {
  const logs = await prisma.auditLog.findMany({
    where: { actorId: builderId, entityType: 'BUILDER_ENQUIRY' },
    orderBy: { createdAt: 'desc' },
  });

  const latestById = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!latestById.has(log.entityId)) {
      latestById.set(log.entityId, log);
    }
  }

  const term = query.search?.trim().toLowerCase();
  return Array.from(latestById.values())
    .map(log => {
      const meta = (log.metadata ?? {}) as EnquiryMetadata;
      return { id: log.entityId, ...meta, status: meta.status ?? 'NEW', updatedAt: log.createdAt };
    })
    .filter(e => (!query.status ? true : e.status === query.status))
    .filter(e =>
      !term
        ? true
        : (e.customerName ?? '').toLowerCase().includes(term) ||
          (e.customerContact ?? '').toLowerCase().includes(term) ||
          (e.projectName ?? '').toLowerCase().includes(term) ||
          (e.message ?? '').toLowerCase().includes(term),
    );
}

export async function updateBuilderEnquiry(
  builderId: string,
  enquiryId: string,
  input: z.infer<typeof enquiryUpdateSchema>,
) {
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: builderId, entityType: 'BUILDER_ENQUIRY', entityId: enquiryId },
    orderBy: { createdAt: 'desc' },
  });
  if (!latest) {
    throw ApiError.notFound('Enquiry not found');
  }
  const existing = (latest.metadata ?? {}) as EnquiryMetadata;
  const merged: EnquiryMetadata = { ...existing, ...input };

  const updated = await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: `ENQUIRY_${merged.status}`,
      entityType: 'BUILDER_ENQUIRY',
      entityId: enquiryId,
      metadata: merged as object,
    },
  });
  return { id: enquiryId, ...merged, updatedAt: updated.createdAt };
}
