import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { propertySchema } from './propertyValidation.js';
import { include, propertyAmenities, propertyLocation, seller } from './sellerProperty.service.js';

export const editSchema = propertySchema.omit({ listingType: true, category: true, furnishing: true })
  .partial().strict().refine(input => Object.keys(input).length > 0, 'Provide at least one change');
type Patch = z.infer<typeof editSchema> & { negotiable?: boolean };

const owned = (ownerId: string, id: string) => ({
  id, ownerId, owner: seller(ownerId), archivedAt: null,
});
const audit = (actorId: string, entityId: string) => ({
  actorId, entityId, actorRole: 'SELLER', entityType: 'Property', action: 'PROPERTY_UPDATED',
} as const);

export async function editProperty(ownerId: string, id: string, patch: Patch, requestId?: string, pricing = false) {
  try {
    return await prisma.$transaction(async tx => {
      const where = owned(ownerId, id);
      const item = await tx.property.findFirst({ where, include });
      if (!item) throw ApiError.notFound('Property not found');
      if (item.status !== 'DRAFT' && item.status !== 'REJECTED' && !(pricing && item.status === 'PUBLISHED')) {
        throw ApiError.conflict(pricing ? 'Pricing is locked for this listing status' : 'Only draft and rejected properties can be edited');
      }

      const before = {
        ...item, price: Number(item.price), builtUpArea: Number(item.builtUpArea),
        city: item.location.city, state: item.location.state, pincode: item.location.pincode,
        amenities: item.amenities.map(link => link.amenity.name).sort(),
      };
      const changes = (Object.keys(patch) as (keyof Patch)[]).flatMap(field => {
        const previous = before[field];
        const updated = field === 'amenities' ? patch.amenities?.slice().sort() : patch[field];
        return updated === undefined || JSON.stringify(previous) === JSON.stringify(updated)
          ? [] : [{ field, previous, updated }];
      });
      if (!changes.length) throw ApiError.badRequest('No property details changed');

      const { city, state, pincode, amenities, ...details } = patch;
      const moved = changes.some(change => ['city', 'state', 'pincode'].includes(change.field));
      const pin = pincode ?? before.pincode;
      if (moved && !pin) throw ApiError.badRequest('Enter a PIN code for the new location');
      const updated = await tx.property.update({
        where: { ...where, status: item.status, updatedAt: item.updatedAt },
        data: {
          ...details,
          ...(moved && pin ? { location: propertyLocation(city ?? before.city, state ?? before.state, pin) } : {}),
          ...(amenities && changes.some(change => change.field === 'amenities')
            ? { amenities: { deleteMany: {}, create: propertyAmenities(amenities) } } : {}),
        },
        include,
      });
      await tx.auditLog.create({
        data: { ...audit(ownerId, id), requestId, metadata: { changes } },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2025'].includes(error.code)) {
      throw ApiError.conflict('Property changed during save. Reload and try again.');
    }
    throw error;
  }
}

export function propertyHistory(ownerId: string, id: string) {
  return prisma.$transaction(async tx => {
    const item = await tx.property.findFirst({
      where: { id, ownerId, owner: seller(ownerId), OR: [{ archivedAt: null }, { status: 'ARCHIVED' }] },
      select: { id: true },
    });
    if (!item) throw ApiError.notFound('Property not found');
    return tx.auditLog.findMany({
      where: audit(ownerId, id),
      select: { id: true, actorId: true, createdAt: true, metadata: true },
      orderBy: { createdAt: 'desc' },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
