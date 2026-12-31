import {
  Prisma,
  VerificationPriority,
  VerificationStatus,
  type UserRole,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const verificationQueueQuerySchema = z
  .object({
    status: z.nativeEnum(VerificationStatus).optional(),
    priority: z.nativeEnum(VerificationPriority).optional(),
    assignedOfficerId: z.string().uuid().optional(),
    unassigned: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    search: z.string().trim().max(120).optional(),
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
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine(
    (q) => !q.fromDate || !q.toDate || q.fromDate <= q.toDate,
    { message: 'fromDate must be on or before toDate', path: ['toDate'] },
  );

export type VerificationQueueQuery = z.infer<typeof verificationQueueQuerySchema>;

export const verificationQueueService = {
  async listQueue(actorId: string, actorRole: UserRole, query: VerificationQueueQuery) {
    const where: Prisma.VerificationRequestWhereInput = {};

    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;

    if (actorRole !== 'SUPER_ADMIN') {
      where.OR = [{ assignedOfficerId: actorId }, { assignedOfficerId: null }];
    } else if (query.unassigned) {
      where.assignedOfficerId = null;
    } else if (query.assignedOfficerId) {
      where.assignedOfficerId = query.assignedOfficerId;
    }

    if (query.fromDate || query.toDate) {
      where.submittedAt = {
        ...(query.fromDate ? { gte: new Date(`${query.fromDate}T00:00:00.000Z`) } : {}),
        ...(query.toDate ? { lte: new Date(`${query.toDate}T23:59:59.999Z`) } : {}),
      };
    }

    if (query.search) {
      where.property = {
        title: { contains: query.search, mode: 'insensitive' },
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      prisma.verificationRequest.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { submittedAt: query.sortOrder },
        include: {
          property: {
            select: {
              id: true,
              title: true,
              category: true,
              status: true,
              location: { select: { city: true, locality: true } },
            },
          },
          assignedOfficer: {
            select: {
              id: true,
              email: true,
              profile: { select: { fullName: true } },
            },
          },
        },
      }),
      prisma.verificationRequest.count({ where }),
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
