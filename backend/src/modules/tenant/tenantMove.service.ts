import {
  DepositRefundStatus,
  InspectionStatus,
  MoveRequestType,
  MoveStatus,
  NotificationType,
  Prisma,
  RentalAgreementStatus,
  type UserRole,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

const ELIGIBLE_TENANCY_STATUSES: RentalAgreementStatus[] = [
  RentalAgreementStatus.ACTIVE,
  RentalAgreementStatus.EXPIRING_SOON,
  RentalAgreementStatus.RENEWAL_REQUESTED,
];

const ACTIVE_MOVE_OUT_STATUSES: MoveStatus[] = [
  MoveStatus.REQUESTED,
  MoveStatus.INSPECTION_PENDING,
  MoveStatus.OWNER_APPROVED,
];

const MOVE_INCLUDE = {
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
      securityDeposit: true,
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
} satisfies Prisma.TenancyMoveRecordInclude;

type MoveRecordWithRelations = Prisma.TenancyMoveRecordGetPayload<{
  include: typeof MOVE_INCLUDE;
}>;

export interface MoveChecklistItemInput {
  id: string;
  label: string;
  category: 'MOVE_IN' | 'CONDITION';
  checked: boolean;
  conditionNote?: string;
}

export interface SubmitMoveInInput {
  agreementId: string;
  moveInDate: string;
  keyHandoverConfirmed: boolean;
  electricityMeterReading: number;
  waterMeterReading: number;
  checklistItems: MoveChecklistItemInput[];
  notes?: string;
}

export interface SubmitMoveOutInput {
  agreementId: string;
  preferredMoveOutDate: string;
  reason: string;
  electricityMeterReading?: number;
  waterMeterReading?: number;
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

function mapMoveRecordDto(item: MoveRecordWithRelations) {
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
    moveType: item.moveType,
    moveDate: item.moveDate.toISOString().slice(0, 10),
    keyHandoverConfirmed: item.keyHandoverConfirmed,
    electricityMeterReading: item.electricityMeterReading
      ? Number(item.electricityMeterReading)
      : null,
    waterMeterReading: item.waterMeterReading
      ? Number(item.waterMeterReading)
      : null,
    checklistItems: Array.isArray(item.checklistItems) ? item.checklistItems : [],
    reason: item.reason ?? '',
    notes: item.notes ?? '',
    inspectionStatus: item.inspectionStatus,
    ownerConfirmed: item.ownerConfirmed,
    ownerConfirmedAt: item.ownerConfirmedAt
      ? item.ownerConfirmedAt.toISOString()
      : null,
    depositAmount: Number(item.depositAmount),
    refundStatus: item.refundStatus,
    refundAmount: item.refundAmount ? Number(item.refundAmount) : null,
    refundReference: item.refundReference ?? null,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export const tenantMoveService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async getMoveManagementOverview(tenantId: string) {
    const [agreements, moveRecords] = await Promise.all([
      prisma.rentalAgreement.findMany({
        where: {
          tenantId,
          status: { in: ELIGIBLE_TENANCY_STATUSES },
        },
        include: {
          property: { select: { id: true, title: true, addressLine: true } },
          owner: { select: { email: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { endDate: 'desc' },
      }),
      prisma.tenancyMoveRecord.findMany({
        where: { tenantId },
        include: MOVE_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const mappedMoves = moveRecords.map(mapMoveRecordDto);
    const moveIds = mappedMoves.map((m) => m.id);

    const auditLogs = moveIds.length
      ? await prisma.auditLog.findMany({
          where: {
            entityType: 'TENANCY_MOVE_RECORD',
            entityId: { in: moveIds },
          },
          orderBy: { createdAt: 'desc' },
        })
      : [];

    const primaryLease = agreements[0] ?? null;
    const moveInRecord =
      mappedMoves.find((m) => m.moveType === MoveRequestType.MOVE_IN) ?? null;
    const activeMoveOutRequest =
      mappedMoves.find(
        (m) =>
          m.moveType === MoveRequestType.MOVE_OUT &&
          ACTIVE_MOVE_OUT_STATUSES.includes(m.status),
      ) ?? null;
    const latestMoveOut =
      mappedMoves.find((m) => m.moveType === MoveRequestType.MOVE_OUT) ?? null;

    const refundSummary = primaryLease
      ? {
          agreementId: primaryLease.id,
          propertyTitle: primaryLease.property.title,
          securityDeposit: Number(primaryLease.securityDeposit),
          refundStatus:
            latestMoveOut?.refundStatus ?? DepositRefundStatus.HELD_IN_ESCROW,
          refundAmount: latestMoveOut?.refundAmount ?? null,
          refundReference: latestMoveOut?.refundReference ?? null,
          inspectionStatus:
            latestMoveOut?.inspectionStatus ?? InspectionStatus.PENDING,
          ownerConfirmed: latestMoveOut?.ownerConfirmed ?? false,
        }
      : null;

    return {
      leases: agreements.map((agr) => ({
        id: agr.id,
        propertyId: agr.propertyId,
        propertyTitle: agr.property.title,
        propertyAddress: agr.property.addressLine,
        ownerId: agr.ownerId,
        ownerName: agr.owner.profile?.fullName ?? agr.owner.email,
        startDate: agr.startDate.toISOString().slice(0, 10),
        endDate: agr.endDate.toISOString().slice(0, 10),
        securityDeposit: Number(agr.securityDeposit),
        status: agr.status,
      })),
      moveInRecord,
      activeMoveOutRequest,
      refundSummary,
      activities: auditLogs.map((log) => ({
        id: log.id,
        entityId: log.entityId,
        action: log.action,
        createdAt: log.createdAt.toISOString(),
        metadata: log.metadata,
      })),
    };
  },

  async submitMoveIn(
    tenantId: string,
    actorRole: UserRole,
    input: SubmitMoveInInput,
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
        securityDeposit: true,
        status: true,
        property: { select: { title: true } },
      },
    });

    if (!agreement) {
      throw ApiError.notFound('Rental agreement not found');
    }

    if (agreement.tenantId !== tenantId && actorRole !== 'SUPER_ADMIN') {
      throw ApiError.forbidden('You do not have ownership access to this tenancy');
    }

    if (!ELIGIBLE_TENANCY_STATUSES.includes(agreement.status)) {
      throw ApiError.badRequest(
        'Move-in checklist can only be submitted for active tenancies',
      );
    }

    if (!input.keyHandoverConfirmed) {
      throw ApiError.badRequest('Key handover confirmation is required');
    }

    const moveDate = parseIsoDateStrict(input.moveInDate);
    if (
      moveDate.getTime() < agreement.startDate.getTime() ||
      moveDate.getTime() > agreement.endDate.getTime()
    ) {
      throw ApiError.badRequest(
        'Move-in date must fall within the rental agreement start and end dates',
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const existingMoveIn = await tx.tenancyMoveRecord.findFirst({
        where: {
          agreementId: agreement.id,
          tenantId,
          moveType: MoveRequestType.MOVE_IN,
        },
        select: { id: true },
      });

      if (existingMoveIn) {
        throw ApiError.conflict(
          'Move-in checklist has already been submitted for this tenancy',
        );
      }

      const record = await tx.tenancyMoveRecord.create({
        data: {
          agreementId: agreement.id,
          propertyId: agreement.propertyId,
          tenantId,
          ownerId: agreement.ownerId,
          moveType: MoveRequestType.MOVE_IN,
          moveDate,
          keyHandoverConfirmed: true,
          electricityMeterReading: new Prisma.Decimal(input.electricityMeterReading),
          waterMeterReading: new Prisma.Decimal(input.waterMeterReading),
          checklistItems: input.checklistItems as unknown as Prisma.InputJsonValue,
          notes: input.notes?.trim() || null,
          inspectionStatus: InspectionStatus.PASSED,
          ownerConfirmed: true,
          depositAmount: agreement.securityDeposit,
          refundStatus: DepositRefundStatus.HELD_IN_ESCROW,
          status: MoveStatus.COMPLETED,
        },
        include: MOVE_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: agreement.ownerId,
          title: 'Move-In Checklist Completed',
          message: `Tenant completed move-in inspection & meter readings for ${agreement.property.title}.`,
          type: NotificationType.SUCCESS,
          link: '/owner/tenants',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: tenantId,
          actorRole,
          action: 'TENANT_MOVE_IN_SUBMITTED',
          entityType: 'TENANCY_MOVE_RECORD',
          entityId: record.id,
          requestId,
          metadata: {
            agreementId: agreement.id,
            moveInDate: input.moveInDate,
            electricityMeterReading: input.electricityMeterReading,
            waterMeterReading: input.waterMeterReading,
          },
        },
      });

      return record;
    });

    return mapMoveRecordDto(created);
  },

  async submitMoveOut(
    tenantId: string,
    actorRole: UserRole,
    input: SubmitMoveOutInput,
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
        securityDeposit: true,
        status: true,
        property: { select: { title: true } },
      },
    });

    if (!agreement) {
      throw ApiError.notFound('Rental agreement not found');
    }

    if (agreement.tenantId !== tenantId && actorRole !== 'SUPER_ADMIN') {
      throw ApiError.forbidden('You do not have ownership access to this tenancy');
    }

    if (!ELIGIBLE_TENANCY_STATUSES.includes(agreement.status)) {
      throw ApiError.badRequest(
        'Move-out requests can only be submitted for active tenancies',
      );
    }

    const moveOutDate = parseIsoDateStrict(input.preferredMoveOutDate);
    const todayIso = new Date().toISOString().slice(0, 10);
    if (input.preferredMoveOutDate < todayIso) {
      throw ApiError.badRequest('Preferred move-out date cannot be in the past');
    }

    if (moveOutDate.getTime() < agreement.startDate.getTime()) {
      throw ApiError.badRequest(
        'Preferred move-out date cannot be before lease start date',
      );
    }

    try {
      const created = await prisma.$transaction(async (tx) => {
        const existingActive = await tx.tenancyMoveRecord.findFirst({
          where: {
            agreementId: agreement.id,
            tenantId,
            moveType: MoveRequestType.MOVE_OUT,
            status: { in: ACTIVE_MOVE_OUT_STATUSES },
          },
          select: { id: true },
        });

        if (existingActive) {
          throw ApiError.conflict(
            'You already have an active move-out request for this tenancy',
          );
        }

        const record = await tx.tenancyMoveRecord.create({
          data: {
            agreementId: agreement.id,
            propertyId: agreement.propertyId,
            tenantId,
            ownerId: agreement.ownerId,
            moveType: MoveRequestType.MOVE_OUT,
            moveDate: moveOutDate,
            electricityMeterReading:
              typeof input.electricityMeterReading === 'number'
                ? new Prisma.Decimal(input.electricityMeterReading)
                : null,
            waterMeterReading:
              typeof input.waterMeterReading === 'number'
                ? new Prisma.Decimal(input.waterMeterReading)
                : null,
            reason: input.reason.trim(),
            inspectionStatus: InspectionStatus.PENDING,
            ownerConfirmed: false,
            depositAmount: agreement.securityDeposit,
            refundStatus: DepositRefundStatus.PENDING_SETTLEMENT,
            status: MoveStatus.INSPECTION_PENDING,
          },
          include: MOVE_INCLUDE,
        });

        await tx.notification.create({
          data: {
            userId: agreement.ownerId,
            title: 'Move-Out Request & Inspection Required',
            message: `Tenant requested move-out on ${input.preferredMoveOutDate} for ${agreement.property.title}. Owner inspection confirmation required.`,
            type: NotificationType.WARNING,
            link: '/owner/tenants',
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: tenantId,
            actorRole,
            action: 'TENANT_MOVE_OUT_REQUESTED',
            entityType: 'TENANCY_MOVE_RECORD',
            entityId: record.id,
            requestId,
            metadata: {
              agreementId: agreement.id,
              preferredMoveOutDate: input.preferredMoveOutDate,
              requiresOwnerConfirmation: true,
            },
          },
        });

        return record;
      });

      return mapMoveRecordDto(created);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw ApiError.conflict(
          'You already have an active move-out request for this tenancy',
        );
      }
      throw error;
    }
  },

  async getMoveHistory(tenantId: string) {
    const records = await prisma.tenancyMoveRecord.findMany({
      where: { tenantId },
      include: MOVE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    const mapped = records.map(mapMoveRecordDto);
    const ids = mapped.map((m) => m.id);

    const activities = ids.length
      ? await prisma.auditLog.findMany({
          where: {
            entityType: 'TENANCY_MOVE_RECORD',
            entityId: { in: ids },
          },
          orderBy: { createdAt: 'desc' },
        })
      : [];

    return {
      items: mapped,
      count: mapped.length,
      activities: activities.map((log) => ({
        id: log.id,
        entityId: log.entityId,
        action: log.action,
        createdAt: log.createdAt.toISOString(),
        metadata: log.metadata,
      })),
    };
  },
};
