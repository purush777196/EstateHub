import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { propertySchema } from './propertyValidation.js';
import { include, seller } from './sellerProperty.service.js';

const eventSchema = z.object({
  ownerId: z.string(),
  status: z.enum(['PENDING_APPROVAL', 'APPROVED', 'REJECTED']),
  reason: z.string().nullable(),
});
const event = (id: string) => ({ entityType: 'Property', entityId: id, action: 'LISTING_APPROVAL' });

type Request = { ownerId: string; status: 'PENDING_APPROVAL' }
  | { reviewerId: string; status: 'APPROVED' | 'REJECTED'; reason?: string };

export async function changeApproval(id: string, request: Request, requestId?: string) {
  return prisma.$transaction(async tx => {
    const submitting = request.status === 'PENDING_APPROVAL';
    const where = {
      id, archivedAt: null,
      ...(submitting ? { ownerId: request.ownerId, owner: seller(request.ownerId) } : {}),
    };
    // Serialize submissions, decisions and gallery modifications on the same property.
    const item = await tx.property.findFirst({ where, include });
    if (!item) throw ApiError.notFound('Property not found');
    let reason: string | null = null;
    if (submitting) {
      if (item.status !== 'DRAFT' && item.status !== 'REJECTED') {
        throw ApiError.conflict('Only draft or rejected listings can be submitted');
      }
      const { title, description, category, listingType, bedrooms, bathrooms, addressLine, location } = item;
      const details = propertySchema.safeParse({
        title, description, category, listingType, bedrooms, bathrooms, addressLine,
        price: Number(item.price), builtUpArea: Number(item.builtUpArea),
        city: location.city, state: location.state, pincode: location.pincode,
        furnishing: item.furnishing ?? 'UNFURNISHED',
        amenities: item.amenities.map(link => link.amenity.name),
      });
      const errors = details.success ? [] : details.error.issues.map(issue => ({
        field: issue.path.join('.'), message: 'Check ' + issue.path[0],
      }));
      if (!item.images.length) errors.push({ field: 'images', message: 'Add at least one property image' });
      if (errors.length) throw ApiError.badRequest('Complete the listing before submitting', errors);
    } else {
      if (item.ownerId === request.reviewerId) throw ApiError.forbidden('Cannot review your own listing');
      if (item.status !== 'PENDING_APPROVAL') throw ApiError.conflict('Listing is not pending approval');
      if (request.status === 'REJECTED') {
        reason = request.reason?.trim() || null;
        if (!reason) throw ApiError.badRequest('Enter a rejection reason');
      }
    }

    const result = await tx.property.updateMany({
      where: { ...where, ownerId: item.ownerId, status: item.status, updatedAt: item.updatedAt,
        ...(submitting ? { images: { some: {} } } : {}) },
      data: { status: request.status, isVerified: request.status === 'APPROVED' },
    });
    if (!result.count) throw ApiError.conflict('Listing changed. Refresh and try again.');
    await tx.auditLog.create({
      data: {
        ...event(id), requestId,
        actorId: submitting ? request.ownerId : request.reviewerId,
        actorRole: submitting ? 'SELLER' : 'SUPER_ADMIN',
        metadata: { ownerId: item.ownerId, status: request.status, reason },
      },
    });
    return tx.property.findUniqueOrThrow({ where: { id }, include });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(error => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw ApiError.conflict('Listing changed. Refresh and try again.');
    }
    throw error;
  });
}

export function approvalDetails(ownerId: string, id: string) {
  return prisma.$transaction(async tx => {
    const item = await tx.property.findFirst({
      where: { id, ownerId, owner: seller(ownerId) }, select: { status: true },
    });
    if (!item) throw ApiError.notFound('Property not found');
    const logs = await tx.auditLog.findMany({
      where: event(id), select: { id: true, createdAt: true, metadata: true },
      orderBy: { createdAt: 'desc' },
    });
    const history = logs.flatMap(log => {
      const parsed = eventSchema.safeParse(log.metadata);
      if (!parsed.success || parsed.data.ownerId !== ownerId) return [];
      const { status, reason } = parsed.data;
      return [{ id: log.id, status, reason, createdAt: log.createdAt }];
    });
    return {
      history,
      summary: {
        id, status: item.status,
        submittedAt: history.find(entry => entry.status === 'PENDING_APPROVAL')?.createdAt ?? null,
        rejectionReason: item.status === 'REJECTED' ? history[0]?.reason ?? null : null,
      },
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
