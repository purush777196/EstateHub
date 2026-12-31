import {
  NotificationType,
  Prisma,
  PropertyListingType,
  PropertyStatus,
  RentalApplicationStatus,
  type UserRole,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import type { CreateRentalApplicationInput } from './rentalApplicationValidation.js';

const ACTIVE_APPLICATION_STATUSES: RentalApplicationStatus[] = [
  RentalApplicationStatus.SUBMITTED,
  RentalApplicationStatus.UNDER_REVIEW,
  RentalApplicationStatus.APPROVED,
];

const RENTAL_APPLICATION_INCLUDE = {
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

type ApplicationWithRelations = Prisma.RentalApplicationGetPayload<{
  include: typeof RENTAL_APPLICATION_INCLUDE;
}>;

function mapApplicationDto(app: ApplicationWithRelations) {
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
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}

export const rentalApplicationService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async listTenantApplications(tenantId: string) {
    const records = await prisma.rentalApplication.findMany({
      where: { tenantId },
      include: RENTAL_APPLICATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    const items = records.map(mapApplicationDto);
    return {
      items,
      count: items.length,
    };
  },

  async submitApplication(
    tenantId: string,
    actorRole: UserRole,
    input: CreateRentalApplicationInput,
    requestId?: string,
  ) {
    const property = await prisma.property.findFirst({
      where: { id: input.propertyId, archivedAt: null },
      select: {
        id: true,
        title: true,
        price: true,
        listingType: true,
        status: true,
        ownerId: true,
      },
    });

    if (!property) {
      throw ApiError.notFound('Rental property not found');
    }

    if (
      property.listingType !== PropertyListingType.RENT ||
      property.status !== PropertyStatus.PUBLISHED
    ) {
      throw ApiError.badRequest(
        'Applications can only be submitted for available published rental properties',
      );
    }

    const moveInDateObj = new Date(`${input.moveInDate}T00:00:00.000Z`);

    try {
      const created = await prisma.$transaction(async (tx) => {
        const existingActive = await tx.rentalApplication.findFirst({
          where: {
            propertyId: property.id,
            tenantId,
            status: { in: ACTIVE_APPLICATION_STATUSES },
          },
          select: { id: true },
        });

        if (existingActive) {
          throw ApiError.conflict(
            'You already have an active rental application for this property',
          );
        }

        const application = await tx.rentalApplication.create({
          data: {
            propertyId: property.id,
            tenantId,
            ownerId: property.ownerId,
            moveInDate: moveInDateObj,
            leaseDurationMonths: input.leaseDurationMonths,
            occupantsCount: input.occupantsCount,
            monthlyRent: property.price,
            employmentInfo: input.employmentInfo,
            applicantName: input.applicantName,
            applicantPhone: input.applicantPhone,
            message: input.message?.trim() || null,
            status: RentalApplicationStatus.SUBMITTED,
          },
          include: RENTAL_APPLICATION_INCLUDE,
        });

        await tx.notification.create({
          data: {
            userId: property.ownerId,
            title: 'New Rental Application',
            message: `${input.applicantName} applied to rent ${property.title} (move-in ${input.moveInDate}).`,
            type: NotificationType.INFO,
            link: '/owner/tenants',
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: tenantId,
            actorRole,
            action: 'TENANT_APPLICATION_SUBMITTED',
            entityType: 'RENTAL_APPLICATION',
            entityId: application.id,
            requestId,
            metadata: { propertyId: property.id, ownerId: property.ownerId },
          },
        });

        return application;
      });

      return mapApplicationDto(created);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw ApiError.conflict(
          'You already have an active rental application for this property',
        );
      }
      throw error;
    }
  },
};
