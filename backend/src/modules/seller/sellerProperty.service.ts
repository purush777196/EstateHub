import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/database.js';
import type { PropertyInput } from './propertyValidation.js';

const include = {
  location: true,
  amenities: { select: { amenity: { select: { name: true } } } },
} as const;

const seller = (id: string) => ({ id, role: 'SELLER', status: 'ACTIVE', archivedAt: null } as const);

export function listProperties(ownerId: string) {
  return prisma.property.findMany({
    where: { ownerId, owner: seller(ownerId), archivedAt: null },
    include,
    orderBy: { createdAt: 'desc' },
  });
}

export function createDraft(ownerId: string, input: PropertyInput) {
  const { city, state, pincode, amenities, ...details } = input;
  // Location is unique by city and locality. Keep different postal areas separate.
  const locality = state + ' ' + pincode;
  const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80)
    + '-' + randomUUID();

  return prisma.property.create({
    data: {
      ...details,
      slug: slug(details.title),
      status: 'DRAFT',
      owner: { connect: seller(ownerId) },
      location: { connectOrCreate: {
        where: { city_locality: { city, locality } },
        create: { city, state, pincode, locality },
      } },
      amenities: { create: amenities.map(name => ({
        amenity: { connectOrCreate: { where: { name }, create: { name, slug: slug(name) } } },
      })) },
    },
    include,
  });
}
