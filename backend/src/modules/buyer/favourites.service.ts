import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const favouritesService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async listFavourites(userId: string) {
    const records = await prisma.buyerFavourite.findMany({
      where: {
        userId,
        property: { archivedAt: null },
      },
      include: {
        property: {
          include: {
            location: true,
            images: true,
            amenities: { include: { amenity: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const items = records.map((entry) => ({
      ...entry.property,
      favouritedAt: entry.createdAt,
    }));

    return {
      items,
      count: items.length,
    };
  },

  async addFavourite(userId: string, propertyId: string) {
    const property = await prisma.property.findFirst({
      where: { id: propertyId, archivedAt: null },
      select: { id: true },
    });

    if (!property) {
      throw ApiError.notFound('Property not found');
    }

    const existing = await prisma.buyerFavourite.findUnique({
      where: {
        userId_propertyId: { userId, propertyId },
      },
      select: { id: true },
    });

    if (existing) {
      throw ApiError.conflict('Property is already in your favourites');
    }

    const created = await prisma.buyerFavourite.create({
      data: { userId, propertyId },
      include: {
        property: {
          include: {
            location: true,
            images: true,
            amenities: { include: { amenity: true } },
          },
        },
      },
    });

    return {
      id: created.id,
      userId: created.userId,
      propertyId: created.propertyId,
      createdAt: created.createdAt,
      property: created.property,
    };
  },

  async removeFavourite(userId: string, propertyId: string) {
    const existing = await prisma.buyerFavourite.findUnique({
      where: {
        userId_propertyId: { userId, propertyId },
      },
      select: { id: true, userId: true },
    });

    if (!existing) {
      throw ApiError.notFound('Favourite property not found');
    }

    if (existing.userId !== userId) {
      throw ApiError.forbidden('You do not have ownership access to this resource');
    }

    await prisma.buyerFavourite.delete({
      where: {
        userId_propertyId: { userId, propertyId },
      },
    });

    return { propertyId };
  },
};
