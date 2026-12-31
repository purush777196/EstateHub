import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const propertyIdParamSchema = z.object({
  id: z.string().uuid('Invalid property ID'),
});

export const agentPropertyQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum([
    'DRAFT',
    'PENDING_APPROVAL',
    'APPROVED',
    'REJECTED',
    'PUBLISHED',
    'SOLD',
    'RENTED',
    'ARCHIVED',
  ]).optional(),
}).strict();

const select = {
  id: true,
  title: true,
  description: true,
  listingType: true,
  category: true,
  status: true,
  price: true,
  builtUpArea: true,
  bedrooms: true,
  bathrooms: true,
  addressLine: true,
  location: { select: { city: true, state: true, locality: true, pincode: true } },
  createdAt: true,
  updatedAt: true,
} as const;

export async function listAssignedProperties(
  agentId: string,
  query: z.infer<typeof agentPropertyQuerySchema>,
) {
  const where: Prisma.PropertyWhereInput = {
    agentId,
    archivedAt: null,
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { addressLine: { contains: query.search, mode: 'insensitive' } },
            { location: { city: { contains: query.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const properties = await prisma.property.findMany({
    where,
    select,
    orderBy: { createdAt: 'desc' },
  });

  return properties.map(p => ({
    ...p,
    price: Number(p.price),
    builtUpArea: Number(p.builtUpArea),
    city: p.location.city,
    state: p.location.state,
  }));
}

export async function getAssignedProperty(agentId: string, propertyId: string) {
  const property = await prisma.property.findFirst({
    where: {
      id: propertyId,
      agentId,
      archivedAt: null,
    },
    select,
  });

  if (!property) {
    throw ApiError.notFound('Assigned property not found');
  }

  return {
    ...property,
    price: Number(property.price),
    builtUpArea: Number(property.builtUpArea),
    city: property.location.city,
    state: property.location.state,
  };
}
