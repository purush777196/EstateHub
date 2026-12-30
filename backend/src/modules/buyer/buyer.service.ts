import type { UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import type { UpdateBuyerProfileInput } from './buyer.schema.js';

export const buyerProfileService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async getBuyerProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        profile: true,
      },
    });

    if (!user) {
      throw ApiError.notFound('Buyer profile not found');
    }

    return {
      userId: user.id,
      email: user.email,
      fullName: user.profile?.fullName ?? '',
      phone: user.phone ?? '',
      city: user.profile?.city ?? '',
      address: user.profile?.address ?? '',
      preferredPropertyType: user.profile?.preferredPropertyType ?? null,
      preferredLocation: user.profile?.preferredLocation ?? '',
      budgetMin: user.profile?.budgetMin ? Number(user.profile.budgetMin) : 0,
      budgetMax: user.profile?.budgetMax ? Number(user.profile.budgetMax) : 0,
      preferredBedrooms: user.profile?.preferredBedrooms ?? 2,
      preferredFurnishing: user.profile?.preferredFurnishing ?? 'ANY',
    };
  },

  async updateBuyerProfile(
    userId: string,
    actorRole: UserRole,
    input: UpdateBuyerProfileInput,
    requestId?: string,
  ) {
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: { phone: input.phone },
        select: { id: true, email: true, phone: true },
      });

      const profile = await tx.userProfile.upsert({
        where: { userId },
        create: {
          userId,
          fullName: input.fullName,
          city: input.city,
          address: input.address,
          preferredPropertyType: input.preferredPropertyType ?? null,
          preferredLocation: input.preferredLocation,
          budgetMin: input.budgetMin,
          budgetMax: input.budgetMax,
          preferredBedrooms: input.preferredBedrooms,
          preferredFurnishing: input.preferredFurnishing,
        },
        update: {
          fullName: input.fullName,
          city: input.city,
          address: input.address,
          preferredPropertyType: input.preferredPropertyType ?? null,
          preferredLocation: input.preferredLocation,
          budgetMin: input.budgetMin,
          budgetMax: input.budgetMax,
          preferredBedrooms: input.preferredBedrooms,
          preferredFurnishing: input.preferredFurnishing,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          actorRole,
          action: 'BUYER_PROFILE_UPDATED',
          entityType: 'USER_PROFILE',
          entityId: profile.id,
          requestId,
        },
      });

      return { user, profile };
    });

    return {
      userId: updated.user.id,
      email: updated.user.email,
      fullName: updated.profile.fullName,
      phone: updated.user.phone ?? '',
      city: updated.profile.city ?? '',
      address: updated.profile.address ?? '',
      preferredPropertyType: updated.profile.preferredPropertyType,
      preferredLocation: updated.profile.preferredLocation ?? '',
      budgetMin: updated.profile.budgetMin ? Number(updated.profile.budgetMin) : 0,
      budgetMax: updated.profile.budgetMax ? Number(updated.profile.budgetMax) : 0,
      preferredBedrooms: updated.profile.preferredBedrooms ?? 2,
      preferredFurnishing: updated.profile.preferredFurnishing ?? 'ANY',
    };
  },
};
