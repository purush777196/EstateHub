import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { include, seller } from './sellerProperty.service.js';

type Action = 'archive' | 'restore' | 'delete';

export async function changeProperty(ownerId: string, id: string, action: Action, requestId?: string) {
  try {
    return await prisma.$transaction(async tx => {
      const where = { id, ownerId, owner: seller(ownerId) };
      if (action === 'delete') {
        // Block new foreign-key references until the eligibility check and deletion finish.
        await tx.$queryRaw`SELECT id FROM properties WHERE id = ${id}::uuid
          AND owner_id = ${ownerId}::uuid FOR UPDATE`;
      }
      const item = await tx.property.findFirst({
        where, select: { status: true, archivedAt: true, updatedAt: true, title: true },
      });
      if (!item) throw ApiError.notFound('Property not found');
      const archived = item.status === 'ARCHIVED';
      const guard = { ...where, status: item.status, archivedAt: item.archivedAt, updatedAt: item.updatedAt };
      let result;
      if (action === 'delete') {
        if (item.status !== 'DRAFT' || item.archivedAt) {
          throw ApiError.conflict('Only active drafts can be permanently deleted');
        }
        const deleted = await tx.property.deleteMany({
          where: {
            ...guard, purchases: { none: {} }, offers: { none: {} }, visits: { none: {} },
            enquiries: { none: {} }, favouritedBy: { none: {} }, viewHistory: { none: {} },
            images: { none: {} },
          },
        });
        if (!deleted.count) throw ApiError.conflict('Draft has linked records or images. Archive it instead.');
        result = { id };
      } else {
        if (action === 'restore' ? !archived : archived || !!item.archivedAt) {
          throw ApiError.conflict(action === 'restore' ? 'Property is not archived' : 'Property is already archived');
        }
        result = await tx.property.update({
          where: guard,
          data: action === 'archive'
            ? { status: 'ARCHIVED', archivedAt: new Date() }
            : { status: 'DRAFT', archivedAt: null, isVerified: false, isFeatured: false },
          include,
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: ownerId, actorRole: 'SELLER', entityType: 'Property', entityId: id, requestId,
          action: { archive: 'PROPERTY_ARCHIVED', restore: 'PROPERTY_RESTORED', delete: 'DRAFT_DELETED' }[action],
          metadata: { title: item.title, previousStatus: item.status },
        },
      });
      return result;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2025', 'P2003', 'P2034'].includes(error.code)) {
      throw ApiError.conflict('Property changed or has linked records. Refresh your listings.');
    }
    throw error;
  }
}
