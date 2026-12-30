import type { PropertyImage } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { seller } from './sellerProperty.service.js';
import { discardImage, maxImages, storeImage } from './propertyMedia.storage.js';

type Change = { kind: 'upload'; files: Express.Multer.File[] }
  | { kind: 'cover' | 'remove'; imageId: string }
  | { kind: 'reorder'; imageIds: string[] };

const owned = (ownerId: string, id: string) => ({
  id, ownerId, owner: seller(ownerId), archivedAt: null, status: { not: 'ARCHIVED' as const },
});

export async function checkUpload(ownerId: string, id: string) {
  const item = await prisma.property.findFirst({ where: owned(ownerId, id), select: { id: true } });
  if (!item) throw ApiError.notFound('Property not found');
}

export async function changeImages(ownerId: string, id: string, change: Change) {
  const staged: { id: string; url: string }[] = [];
  let removed: PropertyImage | undefined;
  try {
    if (change.kind === 'upload') {
      if (!change.files.length) throw ApiError.badRequest('Select at least one image');
      for (const file of change.files) staged.push(await storeImage(file));
    }
    const result = await prisma.$transaction(async tx => {
      // Serialize gallery writes so concurrent uploads cannot exceed the cap.
      await tx.$queryRaw`SELECT id FROM properties WHERE id = ${id}::uuid
        AND owner_id = ${ownerId}::uuid FOR UPDATE`;
      const item = await tx.property.findFirst({
        where: owned(ownerId, id),
        select: { images: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
      });
      if (!item) throw ApiError.notFound('Property not found');
      let images = item.images;
      if (change.kind === 'upload') {
        if (images.length + staged.length > maxImages) throw ApiError.conflict('Maximum 10 images per property');
        await tx.propertyImage.createMany({
          data: staged.map((image, index) => ({
            ...image, propertyId: id, sortOrder: images.length + index, isCover: !images.length && !index,
          })),
        });
      } else if (change.kind === 'reorder') {
        const ranks = new Map(change.imageIds.map((imageId, i) => [imageId, i]));
        if (change.imageIds.length !== images.length || images.some(image => !ranks.has(image.id))) {
          throw ApiError.badRequest('Provide every property image exactly once');
        }
        images.sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!);
      } else {
        const target = images.find(image => image.id === change.imageId);
        if (!target) throw ApiError.notFound('Property image not found');
        if (change.kind === 'remove') {
          removed = target;
          await tx.propertyImage.delete({ where: { id: target.id, propertyId: id } });
          images = images.filter(image => image !== target);
        }
      }
      const cover = change.kind === 'cover' ? change.imageId : (images.find(image => image.isCover) ?? images[0])?.id;
      for (const [sortOrder, image] of images.entries()) {
        const isCover = image.id === cover;
        if (image.sortOrder !== sortOrder || image.isCover !== isCover) {
          await tx.propertyImage.update({ where: { id: image.id, propertyId: id }, data: { sortOrder, isCover } });
        }
      }
      return tx.propertyImage.findMany({ where: { propertyId: id }, orderBy: { sortOrder: 'asc' } });
    });
    if (removed) await discardImage(removed);
    return result;
  } catch (error) {
    await Promise.all(staged.map(discardImage));
    throw error;
  }
}
