import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const occupancyUpdateSchema = z.object({
  occupancyStatus: z.enum(['OCCUPIED', 'VACANT']),
}).strict();

export const propertyIdParamSchema = z.object({
  id: z.string().uuid('Invalid property ID'),
});

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } as const);

const occupancySelect = {
  id: true,
  title: true,
  status: true,
  price: true,
  location: { select: { city: true } },
  _count: {
    select: {
      rentalApps: { where: { status: 'APPROVED' as const } },
    },
  },
} as const;

type OccupancyRecord = {
  id: string;
  title: string;
  status: string;
  price: unknown;
  location: { city: string };
  _count: { rentalApps: number };
};

export function deriveOccupancy(property: OccupancyRecord) {
  const activeLeaseCount = property._count.rentalApps;
  const isOccupied = activeLeaseCount > 0 || property.status === 'RENTED';
  return {
    id: property.id,
    title: property.title,
    city: property.location.city,
    monthlyRent: Number(property.price),
    propertyStatus: property.status,
    occupancyStatus: isOccupied ? ('OCCUPIED' as const) : ('VACANT' as const),
    activeLeaseCount,
    derivedFromLease: activeLeaseCount > 0,
  };
}

export async function listOwnerOccupancy(ownerId: string) {
  const properties = await prisma.property.findMany({
    where: {
      ownerId,
      owner: owner(ownerId),
      listingType: 'RENT',
      archivedAt: null,
      status: { not: 'ARCHIVED' },
    },
    select: occupancySelect,
    orderBy: { createdAt: 'desc' },
  });

  const items = properties.map(deriveOccupancy);
  const totalProperties = items.length;
  const occupiedCount = items.filter(item => item.occupancyStatus === 'OCCUPIED').length;
  const vacantCount = totalProperties - occupiedCount;
  const occupancyRate = totalProperties > 0 ? Math.round((occupiedCount / totalProperties) * 100) : 0;

  return {
    summary: {
      totalProperties,
      occupiedCount,
      vacantCount,
      occupancyRate,
    },
    properties: items,
  };
}

export async function getPropertyOccupancy(ownerId: string, propertyId: string) {
  const property = await prisma.property.findFirst({
    where: {
      id: propertyId,
      ownerId,
      owner: owner(ownerId),
      listingType: 'RENT',
    },
    select: occupancySelect,
  });
  if (!property) {
    throw ApiError.notFound('Rental property not found');
  }
  return deriveOccupancy(property);
}

export async function updatePropertyOccupancy(
  ownerId: string,
  propertyId: string,
  occupancyStatus: 'OCCUPIED' | 'VACANT',
) {
  const existing = await prisma.property.findFirst({
    where: {
      id: propertyId,
      ownerId,
      owner: owner(ownerId),
      listingType: 'RENT',
    },
    select: occupancySelect,
  });
  if (!existing) {
    throw ApiError.notFound('Rental property not found');
  }

  const activeLeaseCount = existing._count.rentalApps;
  if (occupancyStatus === 'VACANT' && activeLeaseCount > 0) {
    throw ApiError.conflict('Cannot mark property vacant while an active lease exists');
  }
  if (occupancyStatus === 'OCCUPIED' && activeLeaseCount === 0) {
    throw ApiError.conflict('Cannot mark property occupied without an active approved lease');
  }

  const nextStatus = occupancyStatus === 'OCCUPIED' ? 'RENTED' : 'PUBLISHED';
  const updated = await prisma.property.update({
    where: { id: propertyId },
    data: { status: nextStatus },
    select: occupancySelect,
  });

  return deriveOccupancy(updated);
}
