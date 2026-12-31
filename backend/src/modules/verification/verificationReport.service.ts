import { Prisma, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const verificationReportQuerySchema = z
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
  })
  .refine((q) => !q.fromDate || !q.toDate || q.fromDate <= q.toDate, {
    message: 'fromDate must be on or before toDate',
    path: ['toDate'],
  });

export const verificationAuditQuerySchema = z
  .object({
    requestId: z.string().uuid().optional(),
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

export type VerificationReportQuery = z.infer<typeof verificationReportQuerySchema>;
export type VerificationAuditQuery = z.infer<typeof verificationAuditQuerySchema>;

const VERIFICATION_ENTITY_TYPES = [
  'VERIFICATION_REQUEST',
  'VERIFICATION_DOCUMENT',
  'VERIFICATION_CHECKLIST',
  'VERIFICATION_INSPECTION',
  'VERIFICATION_DECISION',
  'PROPERTY_RERA',
];

export const verificationReportService = {
  async getSummary(actorId: string, actorRole: UserRole, query: VerificationReportQuery) {
    const where: Prisma.VerificationRequestWhereInput = {};
    if (actorRole !== 'SUPER_ADMIN') {
      where.assignedOfficerId = actorId;
    }
    if (query.fromDate || query.toDate) {
      where.submittedAt = {
        ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
        ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
      };
    }

    const records = await prisma.verificationRequest.findMany({
      where,
      select: { id: true, status: true, priority: true, submittedAt: true, decidedAt: true },
    });

    const byStatus: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    for (const r of records) {
      byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
      byPriority[r.priority] = (byPriority[r.priority] ?? 0) + 1;
    }

    return {
      scope: actorRole === 'SUPER_ADMIN' ? 'ALL' : 'ASSIGNED_OFFICER',
      totalRequests: records.length,
      byStatus,
      byPriority,
      decidedCount: records.filter((r) => Boolean(r.decidedAt)).length,
      generatedAt: new Date().toISOString(),
    };
  },

  async getAuditHistory(actorId: string, actorRole: UserRole, query: VerificationAuditQuery) {
    const where: Prisma.AuditLogWhereInput = {
      entityType: { in: VERIFICATION_ENTITY_TYPES },
    };
    if (actorRole !== 'SUPER_ADMIN') {
      where.actorId = actorId;
    }
    if (query.requestId) {
      where.entityId = query.requestId;
    }
    if (query.fromDate || query.toDate) {
      where.createdAt = {
        ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
        ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          actorId: true,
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
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },
};
