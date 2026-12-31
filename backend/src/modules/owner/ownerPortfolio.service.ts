import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { propertySchema } from '../seller/propertyValidation.js';
import { include, propertyAmenities, propertyLocation } from '../seller/sellerProperty.service.js';

export const ownerPropertySchema = propertySchema.extend({
  listingType: z.literal('RENT').default('RENT'),
}).strict();

export const ownerPropertyUpdateSchema = ownerPropertySchema.partial().strict();

export const propertyIdParamSchema = z.object({
  id: z.string().uuid('Invalid property ID'),
});

export type OwnerPropertyInput = z.infer<typeof ownerPropertySchema>;
export type OwnerPropertyUpdateInput = z.infer<typeof ownerPropertyUpdateSchema>;

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } as const);

function slug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80) + '-' + randomUUID();
}

export function listOwnerProperties(ownerId: string, includeArchived = false) {
  return prisma.property.findMany({
    where: {
      ownerId,
      owner: owner(ownerId),
      listingType: 'RENT',
      ...(includeArchived
        ? { OR: [{ archivedAt: null }, { status: 'ARCHIVED' as const }] }
        : { archivedAt: null, status: { not: 'ARCHIVED' as const } }),
    },
    include,
    orderBy: { createdAt: 'desc' },
  });
}

export async function getOwnerProperty(ownerId: string, propertyId: string) {
  const property = await prisma.property.findFirst({
    where: {
      id: propertyId,
      ownerId,
      owner: owner(ownerId),
      listingType: 'RENT',
    },
    include,
  });
  if (!property) {
    throw ApiError.notFound('Rental property not found');
  }
  return property;
}

export async function createOwnerProperty(ownerId: string, input: OwnerPropertyInput) {
  const { city, state, pincode, amenities, ...details } = input;
  try {
    return await prisma.property.create({
      data: {
        ...details,
        listingType: 'RENT',
        slug: slug(details.title),
        status: 'DRAFT',
        owner: { connect: owner(ownerId) },
        location: propertyLocation(city, state, pincode),
        amenities: { create: propertyAmenities(amenities) },
      },
      include,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw ApiError.forbidden('Active property owner account required');
    }
    throw error;
  }
}

export async function updateOwnerProperty(
  ownerId: string,
  propertyId: string,
  input: OwnerPropertyUpdateInput,
) {
  const existing = await prisma.property.findFirst({
    where: { id: propertyId, ownerId, owner: owner(ownerId), listingType: 'RENT' },
    include: { location: true },
  });
  if (!existing) {
    throw ApiError.notFound('Rental property not found');
  }

  const { city, state, pincode, amenities, ...details } = input;
  const locationUpdate = city || state || pincode
    ? propertyLocation(
        city ?? existing.location.city,
        state ?? existing.location.state,
        pincode ?? existing.location.pincode ?? '500001',
      )
    : undefined;

  return prisma.property.update({
    where: { id: propertyId },
    data: {
      ...details,
      ...(locationUpdate ? { location: locationUpdate } : {}),
      ...(amenities
        ? {
            amenities: {
              deleteMany: {},
              create: propertyAmenities(amenities),
            },
          }
        : {}),
    },
    include,
  });
}

export async function deleteOwnerProperty(ownerId: string, propertyId: string) {
  const existing = await prisma.property.findFirst({
    where: { id: propertyId, ownerId, owner: owner(ownerId), listingType: 'RENT' },
    select: {
      id: true,
      status: true,
      _count: {
        select: {
          rentalApps: {
            where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'] } },
          },
          visits: {
            where: { status: { in: ['REQUESTED', 'CONFIRMED', 'RESCHEDULED'] } },
          },
          offers: {
            where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'COUNTERED', 'ACCEPTED'] } },
          },
          purchases: true,
          enquiries: {
            where: { status: { in: ['PENDING', 'RESPONDED'] } },
          },
        },
      },
    },
  });

  if (!existing) {
    throw ApiError.notFound('Rental property not found');
  }

  const counts = existing._count;
  const hasDependents =
    existing.status === 'RENTED' ||
    counts.rentalApps > 0 ||
    counts.visits > 0 ||
    counts.offers > 0 ||
    counts.purchases > 0 ||
    counts.enquiries > 0;

  if (hasDependents) {
    throw ApiError.conflict(
      'Cannot delete property with active leases, applications, visits, or enquiries',
    );
  }

  await prisma.property.delete({ where: { id: propertyId } });
  return { id: propertyId, deleted: true };
}
