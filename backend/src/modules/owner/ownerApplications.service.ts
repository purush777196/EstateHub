import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const applicationIdParamSchema = z.object({
  id: z.string().uuid('Invalid application ID'),
});

export const applicationQuerySchema = z.object({
  status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN']).optional(),
}).strict();

export const applicationDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  note: z.string().trim().max(500).optional(),
}).strict();

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } as const);

const applicationSelect = {
  id: true,
  propertyId: true,
  tenantId: true,
  applicantName: true,
  applicantPhone: true,
  employmentInfo: true,
  moveInDate: true,
  leaseDurationMonths: true,
  occupantsCount: true,
  monthlyRent: true,
  message: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  property: {
    select: {
      id: true,
      title: true,
      location: { select: { city: true } },
    },
  },
  tenant: {
    select: {
      id: true,
      email: true,
    },
  },
} as const;

export async function listOwnerApplications(ownerId: string, status?: string) {
  const apps = await prisma.rentalApplication.findMany({
    where: {
      ownerId,
      property: { ownerId, owner: owner(ownerId) },
      ...(status ? { status: status as 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' } : {}),
    },
    select: applicationSelect,
    orderBy: { createdAt: 'desc' },
  });

  return apps.map(app => ({
    ...app,
    monthlyRent: Number(app.monthlyRent),
    propertyTitle: app.property.title,
    city: app.property.location.city,
    tenantEmail: app.tenant.email,
  }));
}

export async function getOwnerApplication(ownerId: string, applicationId: string) {
  const app = await prisma.rentalApplication.findFirst({
    where: {
      id: applicationId,
      ownerId,
      property: { ownerId, owner: owner(ownerId) },
    },
    select: applicationSelect,
  });

  if (!app) {
    throw ApiError.notFound('Rental application not found');
  }

  return {
    ...app,
    monthlyRent: Number(app.monthlyRent),
    propertyTitle: app.property.title,
    city: app.property.location.city,
    tenantEmail: app.tenant.email,
  };
}

export async function reviewOwnerApplication(
  ownerId: string,
  applicationId: string,
  decision: 'APPROVED' | 'REJECTED',
  note?: string,
) {
  const existing = await prisma.rentalApplication.findFirst({
    where: {
      id: applicationId,
      ownerId,
      property: { ownerId, owner: owner(ownerId) },
    },
    select: {
      id: true,
      propertyId: true,
      tenantId: true,
      status: true,
      property: { select: { title: true } },
    },
  });

  if (!existing) {
    throw ApiError.notFound('Rental application not found');
  }

  if (existing.status !== 'SUBMITTED' && existing.status !== 'UNDER_REVIEW') {
    throw ApiError.conflict(`Cannot change decision for application in ${existing.status} status`);
  }

  return prisma.$transaction(async tx => {
    const updated = await tx.rentalApplication.update({
      where: { id: applicationId },
      data: { status: decision },
      select: applicationSelect,
    });

    if (decision === 'APPROVED') {
      await tx.property.update({
        where: { id: existing.propertyId },
        data: { status: 'RENTED' },
      });
    }

    await tx.notification.create({
      data: {
        userId: existing.tenantId,
        title: decision === 'APPROVED' ? 'Rental Application Approved' : 'Rental Application Update',
        message: note
          ? `Your application for ${existing.property.title} was ${decision.toLowerCase()}. Note: ${note}`
          : `Your application for ${existing.property.title} was ${decision.toLowerCase()}.`,
        type: decision === 'APPROVED' ? 'SUCCESS' : 'INFO',
        link: '/dashboard/tenant/applications',
      },
    });

    return {
      ...updated,
      monthlyRent: Number(updated.monthlyRent),
      propertyTitle: updated.property.title,
      city: updated.property.location.city,
      tenantEmail: updated.tenant.email,
    };
  });
}
