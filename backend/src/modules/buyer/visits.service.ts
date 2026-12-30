import { NotificationType, Prisma, VisitStatus, VisitType, type UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const AVAILABLE_VISIT_SLOTS = [
  '09:30 AM',
  '10:30 AM',
  '11:00 AM',
  '12:00 PM',
  '02:30 PM',
  '04:00 PM',
  '05:30 PM',
] as const;

const ACTIVE_VISIT_STATUSES: VisitStatus[] = [
  VisitStatus.REQUESTED,
  VisitStatus.CONFIRMED,
  VisitStatus.RESCHEDULED,
];

export interface ScheduleVisitInput {
  propertyId: string;
  scheduledDate: string;
  timeSlot: string;
  visitType: VisitType;
  notes?: string;
}

export interface RescheduleVisitInput {
  scheduledDate: string;
  timeSlot: string;
  notes?: string;
}

export const VISIT_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      location: { select: { city: true, locality: true } },
    },
  },
  buyer: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
  host: {
    select: {
      id: true,
      email: true,
      role: true,
      profile: { select: { fullName: true } },
    },
  },
} satisfies Prisma.PropertyVisitInclude;

type VisitWithRelations = Prisma.PropertyVisitGetPayload<{
  include: typeof VISIT_INCLUDE;
}>;

function parseVisitDateOrThrow(dateStr: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw ApiError.badRequest('Visit date must be in YYYY-MM-DD format');
  }

  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateStr) {
    throw ApiError.badRequest('Invalid calendar date for property visit');
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  if (dateStr < todayIso) {
    throw ApiError.badRequest('Visit date cannot be in the past');
  }

  return parsed;
}

export function mapVisitDto(visit: VisitWithRelations) {
  const moving = visit.status === 'RESCHEDULED' && visit.requestedDate != null;
  return {
    id: visit.id,
    propertyId: visit.propertyId,
    propertyTitle: visit.property.title,
    propertyCity: visit.property.location?.city ?? '',
    buyerId: visit.buyerId,
    buyerName: visit.buyer.profile?.fullName ?? visit.buyer.email,
    hostId: visit.hostId,
    hostName: visit.host.profile?.fullName ?? visit.host.email,
    hostRole: visit.host.role === 'AGENT' ? 'AGENT' : 'SELLER',
    scheduledDate: (moving ? visit.requestedDate! : visit.scheduledDate).toISOString().slice(0, 10),
    timeSlot: moving ? visit.requestedSlot ?? visit.timeSlot : visit.timeSlot,
    original: moving ? {
      scheduledDate: visit.scheduledDate.toISOString().slice(0, 10), timeSlot: visit.timeSlot,
      status: visit.originalStatus, notes: visit.notes,
    } : undefined,
    sellerDecision: visit.sellerDecision,
    visitType: visit.visitType,
    status: visit.status,
    requiresConfirmation:
      visit.status === VisitStatus.REQUESTED || visit.status === VisitStatus.RESCHEDULED,
    notes: (moving ? visit.requestedNotes : visit.notes) ?? '',
    createdAt: visit.createdAt,
    updatedAt: visit.updatedAt,
  };
}

export const visitsService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async findVisitBuyerId(visitId: string): Promise<string | null> {
    const visit = await prisma.propertyVisit.findUnique({
      where: { id: visitId },
      select: { buyerId: true },
    });
    return visit?.buyerId ?? null;
  },

  async listVisits(buyerId: string) {
    const visits = await prisma.propertyVisit.findMany({
      where: { buyerId },
      include: VISIT_INCLUDE,
      orderBy: [{ scheduledDate: 'asc' }, { createdAt: 'desc' }],
    });

    const items = visits.map(mapVisitDto);
    return {
      items,
      count: items.length,
    };
  },

  async scheduleVisit(
    buyerId: string,
    actorRole: UserRole,
    input: ScheduleVisitInput,
    requestId?: string,
  ) {
    const parsedDate = parseVisitDateOrThrow(input.scheduledDate);

    const property = await prisma.property.findFirst({
      where: { id: input.propertyId, archivedAt: null },
      select: {
        id: true,
        title: true,
        ownerId: true,
        agentId: true,
      },
    });

    if (!property) {
      throw ApiError.notFound('Property not found');
    }

    const overlapping = await prisma.propertyVisit.findFirst({
      where: {
        AND: [{ OR: [
          { scheduledDate: parsedDate, timeSlot: input.timeSlot },
          { requestedDate: parsedDate, requestedSlot: input.timeSlot },
        ] }],
        status: { in: ACTIVE_VISIT_STATUSES },
        OR: [{ propertyId: property.id }, { buyerId }],
      },
      select: { id: true },
    });

    if (overlapping) {
      throw ApiError.conflict(
        'Selected date and time slot overlaps with an existing active visit booking',
      );
    }

    const hostId = property.agentId ?? property.ownerId;

    const created = await prisma.$transaction(async (tx) => {
      const visit = await tx.propertyVisit.create({
        data: {
          propertyId: property.id,
          buyerId,
          hostId,
          scheduledDate: parsedDate,
          timeSlot: input.timeSlot,
          visitType: input.visitType,
          status: VisitStatus.REQUESTED,
          notes: input.notes?.trim() || null,
        },
        include: VISIT_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: hostId,
          title: 'Visit Confirmation Required',
          message: `New ${input.visitType.toLowerCase()} visit requested for ${property.title} on ${input.scheduledDate} at ${input.timeSlot}.`,
          type: NotificationType.INFO,
          link: '/seller/appointments',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: buyerId,
          actorRole,
          action: 'BUYER_VISIT_REQUESTED',
          entityType: 'PROPERTY_VISIT',
          entityId: visit.id,
          requestId,
        },
      });

      return visit;
    });

    return mapVisitDto(created);
  },

  async rescheduleVisit(
    visitId: string,
    buyerId: string,
    actorRole: UserRole,
    input: RescheduleVisitInput,
    requestId?: string,
  ) {
    const parsedDate = parseVisitDateOrThrow(input.scheduledDate);

    const existing = await prisma.propertyVisit.findUnique({
      where: { id: visitId },
      select: {
        id: true,
        propertyId: true,
        buyerId: true,
        hostId: true,
        updatedAt: true,
        status: true,
        notes: true,
        property: { select: { title: true } },
      },
    });

    if (!existing) {
      throw ApiError.notFound('Visit record not found');
    }

    if (actorRole !== 'SUPER_ADMIN' && existing.buyerId !== buyerId) {
      throw ApiError.forbidden('You do not have ownership access to this visit');
    }

    if (
      existing.status !== VisitStatus.REQUESTED &&
      existing.status !== VisitStatus.CONFIRMED
    ) {
      throw ApiError.badRequest(
        `Cannot reschedule a visit with status ${existing.status}`,
      );
    }

    const overlapping = await prisma.propertyVisit.findFirst({
      where: {
        id: { not: visitId },
        AND: [{ OR: [
          { scheduledDate: parsedDate, timeSlot: input.timeSlot },
          { requestedDate: parsedDate, requestedSlot: input.timeSlot },
        ] }],
        status: { in: ACTIVE_VISIT_STATUSES },
        OR: [{ propertyId: existing.propertyId }, { buyerId: existing.buyerId }],
      },
      select: { id: true },
    });

    if (overlapping) {
      throw ApiError.conflict(
        'Selected reschedule date and time slot overlaps with an existing active visit',
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const visit = await tx.propertyVisit.update({
        where: { id: visitId, status: existing.status, updatedAt: existing.updatedAt },
        data: {
          requestedDate: parsedDate,
          requestedSlot: input.timeSlot,
          requestedNotes: input.notes?.trim() || existing.notes,
          originalStatus: existing.status,
          sellerDecision: null,
          status: VisitStatus.RESCHEDULED,
        },
        include: VISIT_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: existing.hostId,
          title: 'Visit Reschedule Requested',
          message: `Visit for ${existing.property.title} rescheduled to ${input.scheduledDate} at ${input.timeSlot}. Confirmation required.`,
          type: NotificationType.INFO,
          link: '/seller/appointments',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: buyerId,
          actorRole,
          action: 'BUYER_VISIT_RESCHEDULED',
          entityType: 'PROPERTY_VISIT',
          entityId: visitId,
          requestId,
        },
      });

      return visit;
    });

    return mapVisitDto(updated);
  },

  async cancelVisit(
    visitId: string,
    buyerId: string,
    actorRole: UserRole,
    reason?: string,
    requestId?: string,
  ) {
    const existing = await prisma.propertyVisit.findUnique({
      where: { id: visitId },
      select: {
        id: true,
        buyerId: true,
        hostId: true,
        status: true,
        notes: true,
        property: { select: { title: true } },
      },
    });

    if (!existing) {
      throw ApiError.notFound('Visit record not found');
    }

    if (actorRole !== 'SUPER_ADMIN' && existing.buyerId !== buyerId) {
      throw ApiError.forbidden('You do not have ownership access to this visit');
    }

    if (
      existing.status === VisitStatus.COMPLETED ||
      existing.status === VisitStatus.CANCELLED
    ) {
      throw ApiError.badRequest(
        `Cannot cancel a visit with status ${existing.status}`,
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const visit = await tx.propertyVisit.update({
        where: { id: visitId, status: existing.status },
        data: {
          status: VisitStatus.CANCELLED,
          requestedDate: null, requestedSlot: null, requestedNotes: null, originalStatus: null, sellerDecision: null,
          notes: reason?.trim() || existing.notes,
        },
        include: VISIT_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: existing.hostId,
          title: 'Visit Cancelled',
          message: `Buyer cancelled the scheduled visit for ${existing.property.title}.`,
          type: NotificationType.WARNING,
          link: '/seller/appointments',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: buyerId,
          actorRole,
          action: 'BUYER_VISIT_CANCELLED',
          entityType: 'PROPERTY_VISIT',
          entityId: visitId,
          requestId,
        },
      });

      return visit;
    });

    return mapVisitDto(updated);
  },
};
