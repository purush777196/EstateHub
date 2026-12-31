import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const tenantQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN']).optional(),
  propertyId: z.string().uuid('Invalid property ID').optional(),
}).strict();

export const tenantIdParamSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
});

export type TenantQueryInput = z.infer<typeof tenantQuerySchema>;

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } as const);

const tenancySelect = {
  id: true,
  tenantId: true,
  propertyId: true,
  applicantName: true,
  applicantPhone: true,
  employmentInfo: true,
  moveInDate: true,
  leaseDurationMonths: true,
  occupantsCount: true,
  monthlyRent: true,
  status: true,
  createdAt: true,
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
      phone: true,
      profile: { select: { fullName: true } },
    },
  },
} as const;

export async function listOwnerTenants(ownerId: string, query: TenantQueryInput) {
  const where: Prisma.RentalApplicationWhereInput = {
    ownerId,
    property: { ownerId, owner: owner(ownerId) },
    ...(query.status ? { status: query.status } : {}),
    ...(query.propertyId ? { propertyId: query.propertyId } : {}),
    ...(query.search
      ? {
          OR: [
            { applicantName: { contains: query.search, mode: 'insensitive' } },
            { applicantPhone: { contains: query.search, mode: 'insensitive' } },
            { property: { title: { contains: query.search, mode: 'insensitive' } } },
            { tenant: { email: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const records = await prisma.rentalApplication.findMany({
    where,
    select: tenancySelect,
    orderBy: { createdAt: 'desc' },
  });

  return records.map(record => ({
    id: record.id,
    tenantId: record.tenantId,
    tenantName: record.tenant.profile?.fullName || record.applicantName,
    email: record.tenant.email,
    phone: record.applicantPhone || record.tenant.phone || '',
    employmentInfo: record.employmentInfo,
    propertyId: record.propertyId,
    propertyTitle: record.property.title,
    city: record.property.location.city,
    moveInDate: record.moveInDate,
    leaseDurationMonths: record.leaseDurationMonths,
    occupantsCount: record.occupantsCount,
    monthlyRent: Number(record.monthlyRent),
    status: record.status,
    createdAt: record.createdAt,
  }));
}

export async function getOwnerTenantHistory(ownerId: string, tenantId: string) {
  const records = await prisma.rentalApplication.findMany({
    where: {
      ownerId,
      tenantId,
      property: { ownerId, owner: owner(ownerId) },
    },
    select: tenancySelect,
    orderBy: { createdAt: 'desc' },
  });

  if (records.length === 0) {
    throw ApiError.notFound('Tenant history not found for your properties');
  }

  return records.map(record => ({
    id: record.id,
    propertyId: record.propertyId,
    propertyTitle: record.property.title,
    city: record.property.location.city,
    moveInDate: record.moveInDate,
    leaseDurationMonths: record.leaseDurationMonths,
    monthlyRent: Number(record.monthlyRent),
    status: record.status,
    createdAt: record.createdAt,
  }));
}
