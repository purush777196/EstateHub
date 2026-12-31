import {
  AuditLog,
  NotificationType,
  Prisma,
  RentalApplicationStatus,
  type UserRole,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const WITHDRAWABLE_APPLICATION_STATUSES: RentalApplicationStatus[] = [
  RentalApplicationStatus.SUBMITTED,
  RentalApplicationStatus.UNDER_REVIEW,
];

const APPLICATION_DETAIL_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      price: true,
      location: { select: { city: true, locality: true } },
    },
  },
  tenant: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
  owner: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
} satisfies Prisma.RentalApplicationInclude;

type ApplicationDetailPayload = Prisma.RentalApplicationGetPayload<{
  include: typeof APPLICATION_DETAIL_INCLUDE;
}>;

type AuditLogWithActor = AuditLog & {
  actor?: {
    email: string;
    profile: { fullName: string | null } | null;
  } | null;
};

export interface ApplicationTimelineEvent {
  id: string;
  status: RentalApplicationStatus;
  action: string;
  actor: string;
  date: string;
  note?: string;
}

const AUDIT_ACTION_META: Record<
  string,
  { status: RentalApplicationStatus; label: string }
> = {
  TENANT_APPLICATION_SUBMITTED: {
    status: RentalApplicationStatus.SUBMITTED,
    label: 'Application Submitted',
  },
  TENANT_APPLICATION_UNDER_REVIEW: {
    status: RentalApplicationStatus.UNDER_REVIEW,
    label: 'Moved to Under Review',
  },
  TENANT_APPLICATION_APPROVED: {
    status: RentalApplicationStatus.APPROVED,
    label: 'Application Approved',
  },
  TENANT_APPLICATION_REJECTED: {
    status: RentalApplicationStatus.REJECTED,
    label: 'Application Rejected',
  },
  TENANT_APPLICATION_WITHDRAWN: {
    status: RentalApplicationStatus.WITHDRAWN,
    label: 'Application Withdrawn',
  },
};

const STATUS_FALLBACK_LABEL: Record<RentalApplicationStatus, string> = {
  SUBMITTED: 'Application Submitted',
  UNDER_REVIEW: 'Application Under Review',
  APPROVED: 'Application Approved',
  REJECTED: 'Application Rejected',
  WITHDRAWN: 'Application Withdrawn',
};

function readMetadataString(
  metadata: Prisma.JsonValue | null | undefined,
  key: string,
): string | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return undefined;
  }
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function extractRejectionReason(
  status: RentalApplicationStatus,
  auditLogs: AuditLogWithActor[],
): string | null {
  if (status !== RentalApplicationStatus.REJECTED) {
    return null;
  }

  for (let i = auditLogs.length - 1; i >= 0; i -= 1) {
    const log = auditLogs[i];
    const explicit = readMetadataString(log.metadata, 'rejectionReason');
    if (explicit) return explicit;
    if (log.action.includes('REJECTED')) {
      const reason = readMetadataString(log.metadata, 'reason');
      if (reason) return reason;
    }
  }

  return null;
}

function buildApplicationTimeline(
  app: ApplicationDetailPayload,
  auditLogs: AuditLogWithActor[],
): ApplicationTimelineEvent[] {
  const applicantName =
    app.applicantName || app.tenant.profile?.fullName || app.tenant.email;
  const ownerName = app.owner.profile?.fullName ?? app.owner.email;

  const events: ApplicationTimelineEvent[] = [];

  for (const log of auditLogs) {
    const meta = AUDIT_ACTION_META[log.action];
    const actorName =
      log.actor?.profile?.fullName ??
      log.actor?.email ??
      (meta?.status === RentalApplicationStatus.SUBMITTED ||
      meta?.status === RentalApplicationStatus.WITHDRAWN
        ? applicantName
        : ownerName);

    const note =
      readMetadataString(log.metadata, 'rejectionReason') ??
      readMetadataString(log.metadata, 'reason') ??
      readMetadataString(log.metadata, 'note');

    events.push({
      id: log.id,
      status: meta?.status ?? app.status,
      action: meta?.label ?? log.action.replace(/_/g, ' '),
      actor: actorName,
      date: log.createdAt.toISOString(),
      note:
        note ??
        (meta?.status === RentalApplicationStatus.SUBMITTED && app.message
          ? app.message
          : undefined),
    });
  }

  if (
    !events.some((event) => event.status === RentalApplicationStatus.SUBMITTED)
  ) {
    events.unshift({
      id: `submitted-${app.id}`,
      status: RentalApplicationStatus.SUBMITTED,
      action: 'Application Submitted',
      actor: applicantName,
      date: app.createdAt.toISOString(),
      note: app.message ?? undefined,
    });
  }

  if (
    app.status !== RentalApplicationStatus.SUBMITTED &&
    !events.some((event) => event.status === app.status)
  ) {
    const rejectionReason = extractRejectionReason(app.status, auditLogs);
    events.push({
      id: `status-${app.id}-${app.status}`,
      status: app.status,
      action: STATUS_FALLBACK_LABEL[app.status],
      actor:
        app.status === RentalApplicationStatus.WITHDRAWN
          ? applicantName
          : ownerName,
      date: app.updatedAt.toISOString(),
      note: rejectionReason ?? undefined,
    });
  }

  return events;
}

function mapApplicationDetailsDto(
  app: ApplicationDetailPayload,
  auditLogs: AuditLogWithActor[],
) {
  const rejectionReason = extractRejectionReason(app.status, auditLogs);
  return {
    id: app.id,
    propertyId: app.propertyId,
    propertyTitle: app.property.title,
    propertyCity: app.property.location?.city ?? '',
    propertyLocality: app.property.location?.locality ?? '',
    monthlyRent: Number(app.monthlyRent),
    tenantId: app.tenantId,
    tenantName: app.applicantName || app.tenant.profile?.fullName || app.tenant.email,
    tenantPhone: app.applicantPhone,
    ownerId: app.ownerId,
    ownerName: app.owner.profile?.fullName ?? app.owner.email,
    moveInDate: app.moveInDate.toISOString().slice(0, 10),
    leaseDurationMonths: app.leaseDurationMonths,
    occupantsCount: app.occupantsCount,
    employmentInfo: app.employmentInfo,
    message: app.message ?? '',
    status: app.status,
    canWithdraw: WITHDRAWABLE_APPLICATION_STATUSES.includes(app.status),
    rejectionReason,
    submittedAt: app.createdAt.toISOString(),
    lastUpdatedAt: app.updatedAt.toISOString(),
    createdAt: app.createdAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
    timeline: buildApplicationTimeline(app, auditLogs),
  };
}

export const applicationStatusService = {
  async findApplicationTenantId(applicationId: string): Promise<string | null> {
    const application = await prisma.rentalApplication.findUnique({
      where: { id: applicationId },
      select: { tenantId: true },
    });
    return application?.tenantId ?? null;
  },

  async getApplicationDetails(applicationId: string) {
    const application = await prisma.rentalApplication.findUnique({
      where: { id: applicationId },
      include: APPLICATION_DETAIL_INCLUDE,
    });

    if (!application) {
      throw ApiError.notFound('Rental application not found');
    }

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        entityType: 'RENTAL_APPLICATION',
        entityId: application.id,
      },
      include: {
        actor: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return mapApplicationDetailsDto(application, auditLogs);
  },

  async withdrawApplication(
    applicationId: string,
    actorId: string,
    actorRole: UserRole,
    reason?: string,
    requestId?: string,
  ) {
    const trimmedReason = reason?.trim() || undefined;

    await prisma.$transaction(async (tx) => {
      const existing = await tx.rentalApplication.findUnique({
        where: { id: applicationId },
        select: {
          id: true,
          tenantId: true,
          ownerId: true,
          applicantName: true,
          status: true,
          property: { select: { title: true } },
        },
      });

      if (!existing) {
        throw ApiError.notFound('Rental application not found');
      }

      if (existing.tenantId !== actorId && actorRole !== 'SUPER_ADMIN') {
        throw ApiError.forbidden('You do not have ownership access to this resource');
      }

      if (!WITHDRAWABLE_APPLICATION_STATUSES.includes(existing.status)) {
        throw ApiError.badRequest(
          `Applications with status ${existing.status} cannot be withdrawn`,
        );
      }

      const updatedCount = await tx.rentalApplication.updateMany({
        where: {
          id: applicationId,
          status: { in: WITHDRAWABLE_APPLICATION_STATUSES },
        },
        data: {
          status: RentalApplicationStatus.WITHDRAWN,
        },
      });

      if (updatedCount.count === 0) {
        throw ApiError.conflict(
          'Application status changed concurrently and can no longer be withdrawn',
        );
      }

      await tx.notification.create({
        data: {
          userId: existing.ownerId,
          title: 'Rental Application Withdrawn',
          message: `${existing.applicantName} withdrew their rental application for ${existing.property.title}.`,
          type: NotificationType.INFO,
          link: '/owner/tenants',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'TENANT_APPLICATION_WITHDRAWN',
          entityType: 'RENTAL_APPLICATION',
          entityId: applicationId,
          requestId,
          metadata: {
            previousStatus: existing.status,
            ...(trimmedReason ? { reason: trimmedReason } : {}),
          },
        },
      });
    });

    return this.getApplicationDetails(applicationId);
  },
};
