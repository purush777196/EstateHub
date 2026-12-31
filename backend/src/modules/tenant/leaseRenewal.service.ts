import {
  LeaseRenewalStatus,
  NotificationType,
  Prisma,
  RentalAgreementStatus,
  type UserRole,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

const ELIGIBLE_RENEWAL_STATUSES: RentalAgreementStatus[] = [
  RentalAgreementStatus.ACTIVE,
  RentalAgreementStatus.EXPIRING_SOON,
  RentalAgreementStatus.RENEWAL_REQUESTED,
];

const RENEWAL_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      addressLine: true,
      location: { select: { city: true } },
    },
  },
  agreement: {
    select: {
      id: true,
      startDate: true,
      endDate: true,
      monthlyRent: true,
      status: true,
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
} satisfies Prisma.LeaseRenewalRequestInclude;

type RenewalWithRelations = Prisma.LeaseRenewalRequestGetPayload<{
  include: typeof RENEWAL_INCLUDE;
}>;

export interface CreateLeaseRenewalInput {
  agreementId: string;
  proposedDurationMonths: number;
  proposedStartDate?: string;
  message?: string;
}

function parseIsoDateStrict(dateStr: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw ApiError.badRequest('Date must be in YYYY-MM-DD format');
  }
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dateStr
  ) {
    throw ApiError.badRequest('Invalid calendar date');
  }
  return parsed;
}

export function calculateRenewalWindow(
  currentEndDate: Date,
  durationMonths: number,
  requestedStartDateStr?: string,
) {
  const defaultStart = new Date(
    Date.UTC(
      currentEndDate.getUTCFullYear(),
      currentEndDate.getUTCMonth(),
      currentEndDate.getUTCDate() + 1,
    ),
  );

  let proposedStartDate = defaultStart;
  if (requestedStartDateStr) {
    const parsed = parseIsoDateStrict(requestedStartDateStr);
    const leaseEndUtc = Date.UTC(
      currentEndDate.getUTCFullYear(),
      currentEndDate.getUTCMonth(),
      currentEndDate.getUTCDate(),
    );
    if (parsed.getTime() < leaseEndUtc) {
      throw ApiError.badRequest(
        'Proposed renewal start date cannot be earlier than the current lease expiry date',
      );
    }
    proposedStartDate = parsed;
  }

  const proposedEndDate = new Date(
    Date.UTC(
      proposedStartDate.getUTCFullYear(),
      proposedStartDate.getUTCMonth() + durationMonths,
      proposedStartDate.getUTCDate() - 1,
    ),
  );

  return { proposedStartDate, proposedEndDate };
}

function mapRenewalDto(item: RenewalWithRelations) {
  return {
    id: item.id,
    agreementId: item.agreementId,
    propertyId: item.propertyId,
    propertyTitle: item.property.title,
    propertyAddress: item.property.addressLine,
    propertyCity: item.property.location?.city ?? '',
    tenantId: item.tenantId,
    tenantName: item.tenant.profile?.fullName ?? item.tenant.email,
    ownerId: item.ownerId,
    ownerName: item.owner.profile?.fullName ?? item.owner.email,
    currentStartDate: item.agreement.startDate.toISOString().slice(0, 10),
    currentEndDate: item.agreement.endDate.toISOString().slice(0, 10),
    currentMonthlyRent: Number(item.agreement.monthlyRent),
    currentAgreementStatus: item.agreement.status,
    proposedDurationMonths: item.proposedDurationMonths,
    proposedStartDate: item.proposedStartDate.toISOString().slice(0, 10),
    proposedEndDate: item.proposedEndDate.toISOString().slice(0, 10),
    message: item.message ?? '',
    ownerDecisionNote: item.ownerDecisionNote ?? null,
    status: item.status,
    canWithdraw: item.status === LeaseRenewalStatus.PENDING,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export const leaseRenewalService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async findRenewalTenantId(renewalId: string): Promise<string | null> {
    const req = await prisma.leaseRenewalRequest.findUnique({
      where: { id: renewalId },
      select: { tenantId: true },
    });
    return req?.tenantId ?? null;
  },

  async listRenewalRequests(tenantId: string) {
    const records = await prisma.leaseRenewalRequest.findMany({
      where: { tenantId },
      include: RENEWAL_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    const items = records.map(mapRenewalDto);
    return {
      items,
      count: items.length,
    };
  },

  async getRenewalRequestById(renewalId: string) {
    const record = await prisma.leaseRenewalRequest.findUnique({
      where: { id: renewalId },
      include: RENEWAL_INCLUDE,
    });

    if (!record) {
      throw ApiError.notFound('Lease renewal request not found');
    }

    return mapRenewalDto(record);
  },

  async submitRenewalRequest(
    tenantId: string,
    actorRole: UserRole,
    input: CreateLeaseRenewalInput,
    requestId?: string,
  ) {
    const agreement = await prisma.rentalAgreement.findUnique({
      where: { id: input.agreementId },
      select: {
        id: true,
        tenantId: true,
        ownerId: true,
        propertyId: true,
        startDate: true,
        endDate: true,
        status: true,
        property: { select: { title: true } },
      },
    });

    if (!agreement) {
      throw ApiError.notFound('Rental agreement not found');
    }

    if (agreement.tenantId !== tenantId && actorRole !== 'SUPER_ADMIN') {
      throw ApiError.forbidden('You do not have ownership access to this lease');
    }

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    if (
      !ELIGIBLE_RENEWAL_STATUSES.includes(agreement.status) ||
      agreement.endDate < todayStart
    ) {
      throw ApiError.badRequest(
        'Lease renewal requests can only be submitted for eligible active leases',
      );
    }

    const { proposedStartDate, proposedEndDate } = calculateRenewalWindow(
      agreement.endDate,
      input.proposedDurationMonths,
      input.proposedStartDate,
    );

    try {
      const created = await prisma.$transaction(async (tx) => {
        const existingPending = await tx.leaseRenewalRequest.findFirst({
          where: {
            agreementId: agreement.id,
            tenantId,
            status: LeaseRenewalStatus.PENDING,
          },
          select: { id: true },
        });

        if (existingPending) {
          throw ApiError.conflict(
            'You already have a pending lease renewal request for this agreement',
          );
        }

        const record = await tx.leaseRenewalRequest.create({
          data: {
            agreementId: agreement.id,
            propertyId: agreement.propertyId,
            tenantId,
            ownerId: agreement.ownerId,
            proposedDurationMonths: input.proposedDurationMonths,
            proposedStartDate,
            proposedEndDate,
            message: input.message?.trim() || null,
            status: LeaseRenewalStatus.PENDING,
          },
          include: RENEWAL_INCLUDE,
        });

        await tx.notification.create({
          data: {
            userId: agreement.ownerId,
            title: 'New Lease Renewal Request',
            message: `Tenant requested a ${input.proposedDurationMonths}-month renewal for ${agreement.property.title}.`,
            type: NotificationType.INFO,
            link: '/owner/agreements',
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: tenantId,
            actorRole,
            action: 'TENANT_LEASE_RENEWAL_REQUESTED',
            entityType: 'LEASE_RENEWAL_REQUEST',
            entityId: record.id,
            requestId,
            metadata: {
              agreementId: agreement.id,
              ownerId: agreement.ownerId,
              proposedDurationMonths: input.proposedDurationMonths,
            },
          },
        });

        return record;
      });

      return mapRenewalDto(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw ApiError.conflict(
          'You already have a pending lease renewal request for this agreement',
        );
      }
      throw error;
    }
  },

  async withdrawRenewalRequest(
    renewalId: string,
    actorId: string,
    actorRole: UserRole,
    reason?: string,
    requestId?: string,
  ) {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.leaseRenewalRequest.findUnique({
        where: { id: renewalId },
        select: {
          id: true,
          tenantId: true,
          ownerId: true,
          status: true,
          property: { select: { title: true } },
        },
      });

      if (!existing) {
        throw ApiError.notFound('Lease renewal request not found');
      }

      if (existing.tenantId !== actorId && actorRole !== 'SUPER_ADMIN') {
        throw ApiError.forbidden('You do not have ownership access to this resource');
      }

      if (existing.status !== LeaseRenewalStatus.PENDING) {
        throw ApiError.badRequest(
          `Renewal requests with status ${existing.status} cannot be withdrawn`,
        );
      }

      const result = await tx.leaseRenewalRequest.updateMany({
        where: {
          id: renewalId,
          status: LeaseRenewalStatus.PENDING,
        },
        data: {
          status: LeaseRenewalStatus.WITHDRAWN,
        },
      });

      if (result.count === 0) {
        throw ApiError.conflict(
          'Renewal request status changed concurrently and cannot be withdrawn',
        );
      }

      await tx.notification.create({
        data: {
          userId: existing.ownerId,
          title: 'Lease Renewal Request Withdrawn',
          message: `Tenant withdrew their lease renewal request for ${existing.property.title}.`,
          type: NotificationType.INFO,
          link: '/owner/agreements',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'TENANT_LEASE_RENEWAL_WITHDRAWN',
          entityType: 'LEASE_RENEWAL_REQUEST',
          entityId: renewalId,
          requestId,
          metadata: reason?.trim() ? { reason: reason.trim() } : undefined,
        },
      });
    });

    return this.getRenewalRequestById(renewalId);
  },
};
