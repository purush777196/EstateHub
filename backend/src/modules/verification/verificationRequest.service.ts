import {
  PropertyStatus,
  VerificationPriority,
  VerificationStatus,
  type UserRole,
} from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

const ELIGIBLE_PROPERTY_STATUSES = new Set<PropertyStatus>([
  PropertyStatus.DRAFT,
  PropertyStatus.PENDING_APPROVAL,
  PropertyStatus.REJECTED,
]);

const ACTIVE_REQUEST_STATUSES: VerificationStatus[] = [
  VerificationStatus.PENDING,
  VerificationStatus.IN_REVIEW,
  VerificationStatus.DOCUMENTS_REQUIRED,
  VerificationStatus.INSPECTION_SCHEDULED,
];

const STAFF_ROLES = new Set<UserRole>(['VERIFICATION_OFFICER', 'SUPER_ADMIN']);

const ALLOWED_TRANSITIONS: Record<VerificationStatus, VerificationStatus[]> = {
  PENDING: [VerificationStatus.IN_REVIEW, VerificationStatus.CANCELLED],
  IN_REVIEW: [
    VerificationStatus.DOCUMENTS_REQUIRED,
    VerificationStatus.INSPECTION_SCHEDULED,
    VerificationStatus.CANCELLED,
  ],
  DOCUMENTS_REQUIRED: [VerificationStatus.IN_REVIEW, VerificationStatus.CANCELLED],
  INSPECTION_SCHEDULED: [VerificationStatus.IN_REVIEW, VerificationStatus.CANCELLED],
  APPROVED: [],
  REJECTED: [],
  CANCELLED: [],
};

export const createVerificationRequestSchema = z
  .object({
    propertyId: z.string().uuid('Valid property ID is required'),
    priority: z.nativeEnum(VerificationPriority).optional().default(VerificationPriority.MEDIUM),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export const verificationRequestParamsSchema = z.object({
  id: z.string().uuid('Valid verification request ID is required'),
});

export const updateVerificationStatusSchema = z
  .object({
    status: z.nativeEnum(VerificationStatus),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CreateVerificationRequestInput = z.infer<typeof createVerificationRequestSchema>;
export type UpdateVerificationStatusInput = z.infer<typeof updateVerificationStatusSchema>;

export const verificationRequestService = {
  async createRequest(
    actorId: string,
    actorRole: UserRole,
    input: CreateVerificationRequestInput,
    requestId?: string,
  ) {
    const property = await prisma.property.findUnique({
      where: { id: input.propertyId },
      select: { id: true, ownerId: true, agentId: true, status: true, title: true },
    });

    if (!property) {
      throw ApiError.notFound('Property not found');
    }

    const isOwnerOrAgent = property.ownerId === actorId || property.agentId === actorId;
    if (!isOwnerOrAgent && actorRole !== 'SUPER_ADMIN') {
      throw ApiError.forbidden('You do not have permission to request verification for this property');
    }

    if (!ELIGIBLE_PROPERTY_STATUSES.has(property.status)) {
      throw ApiError.badRequest(
        `Property in status ${property.status} is not eligible for a new verification request`,
      );
    }

    const existing = await prisma.verificationRequest.findFirst({
      where: {
        propertyId: input.propertyId,
        status: { in: ACTIVE_REQUEST_STATUSES },
      },
      select: { id: true },
    });

    if (existing) {
      throw ApiError.conflict('An active verification request already exists for this property');
    }

    return prisma.$transaction(async (tx) => {
      const created = await tx.verificationRequest.create({
        data: {
          propertyId: input.propertyId,
          requesterId: actorId,
          priority: input.priority,
          notes: input.notes ?? null,
          status: VerificationStatus.PENDING,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'VERIFICATION_REQUEST_CREATED',
          entityType: 'VERIFICATION_REQUEST',
          entityId: created.id,
          requestId,
          metadata: { propertyId: input.propertyId, priority: input.priority },
        },
      });

      return created;
    });
  },

  async getById(id: string, actorId: string, actorRole: UserRole) {
    const record = await prisma.verificationRequest.findUnique({
      where: { id },
      include: {
        property: { select: { id: true, title: true, status: true, ownerId: true } },
      },
    });

    if (!record) {
      throw ApiError.notFound('Verification request not found');
    }

    const canView =
      STAFF_ROLES.has(actorRole) ||
      record.requesterId === actorId ||
      record.property.ownerId === actorId;

    if (!canView) {
      throw ApiError.forbidden('You are not authorized to view this verification request');
    }

    return record;
  },

  async listMine(actorId: string) {
    return prisma.verificationRequest.findMany({
      where: { requesterId: actorId },
      orderBy: { createdAt: 'desc' },
      include: {
        property: { select: { id: true, title: true, status: true } },
      },
    });
  },

  async transitionStatus(
    id: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateVerificationStatusInput,
    requestId?: string,
  ) {
    const record = await prisma.verificationRequest.findUnique({
      where: { id },
      select: { id: true, requesterId: true, status: true },
    });

    if (!record) {
      throw ApiError.notFound('Verification request not found');
    }

    if (input.status === VerificationStatus.CANCELLED) {
      if (record.requesterId !== actorId && !STAFF_ROLES.has(actorRole)) {
        throw ApiError.forbidden('Only the requester or verification staff can cancel this request');
      }
    } else if (!STAFF_ROLES.has(actorRole)) {
      throw ApiError.forbidden('Only verification staff can transition request lifecycle status');
    }

    const allowed = ALLOWED_TRANSITIONS[record.status] ?? [];
    if (!allowed.includes(input.status)) {
      throw ApiError.badRequest(
        `Invalid status transition from ${record.status} to ${input.status}`,
      );
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.verificationRequest.update({
        where: { id },
        data: {
          status: input.status,
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'VERIFICATION_REQUEST_STATUS_UPDATED',
          entityType: 'VERIFICATION_REQUEST',
          entityId: id,
          requestId,
          metadata: { from: record.status, to: input.status },
        },
      });

      return updated;
    });
  },
};
