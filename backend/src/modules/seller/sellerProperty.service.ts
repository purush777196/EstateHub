import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/database.js';
import type { PropertyInput } from './propertyValidation.js';

export const include = {
  images: { orderBy: { sortOrder: 'asc' } },
  location: true,
  amenities: { select: { amenity: { select: { name: true } } } },
} as const;

export const seller = (id: string) => ({ id, role: 'SELLER', status: 'ACTIVE', archivedAt: null } as const);

export function listProperties(ownerId: string, includeArchived = false) {
  return prisma.property.findMany({
    where: {
      ownerId, owner: seller(ownerId),
      ...(includeArchived ? { OR: [{ archivedAt: null }, { status: 'ARCHIVED' as const }] }
        : { archivedAt: null, status: { not: 'ARCHIVED' as const } }),
    },
    include,
    orderBy: { createdAt: 'desc' },
  });
}

function slug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80) + '-' + randomUUID();
}

export function propertyLocation(city: string, state: string, pincode: string) {
  // Location is unique by city and locality. Keep different postal areas separate.
  const locality = state + ' ' + pincode;
  return { connectOrCreate: {
    where: { city_locality: { city, locality } },
    create: { city, state, pincode, locality },
  } };
}

export function propertyAmenities(names: string[]) {
  return names.map(name => ({
    amenity: { connectOrCreate: { where: { name }, create: { name, slug: slug(name) } } },
  }));
}

export function createDraft(ownerId: string, input: PropertyInput) {
  const { city, state, pincode, amenities, ...details } = input;

  return prisma.property.create({
    data: {
      ...details,
      slug: slug(details.title),
      status: 'DRAFT',
      owner: { connect: seller(ownerId) },
      location: propertyLocation(city, state, pincode),
      amenities: { create: propertyAmenities(amenities) },
    },
    include,
  });
}
