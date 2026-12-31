import { PropertyListingType, PropertyStatus } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { favouritesService } from '../buyer/favourites.service.js';

export const savedRentalsService = {
  findOwnerUserId: favouritesService.findOwnerUserId,

  async listSavedRentals(userId: string) {
    const records = await prisma.buyerFavourite.findMany({
      where: {
        userId,
        property: {
          archivedAt: null,
          listingType: PropertyListingType.RENT,
        },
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
      savedAt: entry.createdAt,
      isAvailable: entry.property.status === PropertyStatus.PUBLISHED,
    }));

    return {
      items,
      count: items.length,
    };
  },

  async saveRental(userId: string, propertyId: string) {
    const property = await prisma.property.findFirst({
      where: { id: propertyId, archivedAt: null },
      select: {
        id: true,
        listingType: true,
        status: true,
      },
    });

    if (!property) {
      throw ApiError.notFound('Property not found');
    }

    if (
      property.listingType !== PropertyListingType.RENT ||
      property.status !== PropertyStatus.PUBLISHED
    ) {
      throw ApiError.badRequest(
        'Only published, available rental properties can be saved',
      );
    }

    const existing = await prisma.buyerFavourite.findUnique({
      where: {
        userId_propertyId: { userId, propertyId },
      },
      select: { id: true },
    });

    if (existing) {
      throw ApiError.conflict('Rental property is already saved');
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
      savedAt: created.createdAt,
      property: {
        ...created.property,
        isAvailable: created.property.status === PropertyStatus.PUBLISHED,
      },
    };
  },

  async removeSavedRental(userId: string, propertyId: string) {
    return favouritesService.removeFavourite(userId, propertyId);
  },
};
