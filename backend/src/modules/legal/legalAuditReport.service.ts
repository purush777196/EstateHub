import { Prisma, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const legalAuditQuerySchema = z
  .object({
    fromDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'fromDate must be YYYY-MM-DD')
      .optional(),
    toDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'toDate must be YYYY-MM-DD')
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine((q) => !q.fromDate || !q.toDate || q.fromDate <= q.toDate, {
    message: 'fromDate must be on or before toDate',
    path: ['toDate'],
  });

export type LegalAuditQuery = z.infer<typeof legalAuditQuerySchema>;

const LEGAL_ENTITY_TYPES = [
  'LEGAL_DOCUMENT',
  'LEGAL_DOCUMENT_FILE',
  'LEGAL_DOCUMENT_VERSION',
  'LEGAL_SALE_AGREEMENT',
  'LEGAL_RENTAL_AGREEMENT',
  'LEGAL_REVIEW_ASSIGNMENT',
  'LEGAL_COMPLIANCE_CHECKLIST',
  'LEGAL_DISPUTE',
  'LEGAL_EXPIRY_REMINDER',
];

const REDACTED_KEYS = new Set([
  'storedName',
  'contentSnapshot',
  'termsSummary',
  'description',
  'sha256',
  'ipAddress',
  'requestId',
]);

export function sanitizeMetadata(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!REDACTED_KEYS.has(k)) {
      clean[k] = v;
    }
  }
  return clean;
}

export const legalAuditReportService = {
  async getAuditEvents(actorId: string, actorRole: UserRole, query: LegalAuditQuery) {
    const where: Prisma.AuditLogWhereInput = {
      entityType: { in: LEGAL_ENTITY_TYPES },
    };
    if (actorRole !== 'SUPER_ADMIN') {
      where.actorId = actorId;
    }
    if (query.fromDate || query.toDate) {
      where.createdAt = {
        ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
        ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [rows, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          actorRole: true,
          action: true,
          entityType: true,
          entityId: true,
          metadata: true,
          createdAt: true,
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      scope: actorRole === 'SUPER_ADMIN' ? 'ALL' : 'ACTOR_SCOPED',
      items: rows.map((r) => ({
        id: r.id,
        actorRole: r.actorRole,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        metadata: sanitizeMetadata(r.metadata),
        createdAt: r.createdAt,
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },

  async exportCsv(actorId: string, actorRole: UserRole, query: LegalAuditQuery) {
    const result = await this.getAuditEvents(actorId, actorRole, query);
    const header = 'id,action,entityType,entityId,actorRole,createdAt';
    const lines = result.items.map((r) =>
      [
        r.id,
        r.action,
        r.entityType,
        r.entityId,
        r.actorRole ?? '',
        new Date(r.createdAt).toISOString(),
      ].join(','),
    );
    return {
      filename: `estatehub-legal-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      csv: [header, ...lines].join('\n'),
    };
  },
};
