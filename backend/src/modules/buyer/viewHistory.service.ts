import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const viewHistoryService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async listViewHistory(userId: string) {
    const records = await prisma.propertyViewHistory.findMany({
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
      orderBy: { viewedAt: 'desc' },
    });

    const items = records.map((entry) => ({
      ...entry.property,
      viewedAt: entry.viewedAt,
    }));

    return {
      items,
      count: items.length,
    };
  },

  async recordView(userId: string, propertyId: string) {
    const property = await prisma.property.findFirst({
      where: { id: propertyId, archivedAt: null },
      select: { id: true },
    });

    if (!property) {
      throw ApiError.notFound('Property not found');
    }

    const now = new Date();
    const record = await prisma.propertyViewHistory.upsert({
      where: {
        userId_propertyId: { userId, propertyId },
      },
      create: {
        userId,
        propertyId,
        viewedAt: now,
      },
      update: {
        viewedAt: now,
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
    });

    return {
      id: record.id,
      userId: record.userId,
      propertyId: record.propertyId,
      viewedAt: record.viewedAt,
      property: record.property,
    };
  },

  async removeEntry(userId: string, propertyId: string) {
    const existing = await prisma.propertyViewHistory.findUnique({
      where: {
        userId_propertyId: { userId, propertyId },
      },
      select: { id: true, userId: true },
    });

    if (!existing) {
      throw ApiError.notFound('View history entry not found');
    }

    if (existing.userId !== userId) {
      throw ApiError.forbidden('You do not have ownership access to this resource');
    }

    await prisma.propertyViewHistory.delete({
      where: {
        userId_propertyId: { userId, propertyId },
      },
    });

    return { propertyId };
  },

  async clearHistory(userId: string) {
    const result = await prisma.propertyViewHistory.deleteMany({
      where: { userId },
    });

    return { clearedCount: result.count };
  },
};
