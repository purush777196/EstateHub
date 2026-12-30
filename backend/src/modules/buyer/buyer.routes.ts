import { PropertyCategory } from '@prisma/client';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { RequestWithMeta } from '../../types/index.js';
import { ApiError } from '../../utils/apiError.js';
import { sendSuccess } from '../../utils/apiResponse.js';

const buyerRouter = Router();

const buyerProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
    phone: z.string().trim().min(7, 'Phone number is required').max(25),
    city: z.string().trim().min(2, 'City is required').max(100),
    address: z.string().trim().min(4, 'Address is required').max(500),
    preferredPropertyType: z.nativeEnum(PropertyCategory).nullable().optional(),
    preferredLocation: z.string().trim().min(2, 'Preferred location is required').max(150),
    budgetMin: z.number().min(0, 'Minimum budget cannot be negative'),
    budgetMax: z.number().min(0, 'Maximum budget cannot be negative'),
    preferredBedrooms: z.number().int().min(0).max(10),
    preferredFurnishing: z.enum(['ANY', 'UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED']),
  })
  .refine((d) => d.budgetMax >= d.budgetMin, {
    message: 'Maximum budget must be greater than or equal to minimum budget',
    path: ['budgetMax'],
  });

buyerRouter.use(requireAuth, requireRole('BUYER', 'SUPER_ADMIN'));

buyerRouter.get('/profile', async (req: Request, res, next) => {
  try {
    const authUser = (req as RequestWithMeta).user!;
    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        profile: true,
      },
    });
    if (!user) throw ApiError.notFound('Buyer profile not found');

    return sendSuccess(
      res,
      {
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
      },
      'Buyer profile retrieved successfully',
    );
  } catch (err) {
    next(err);
  }
});

buyerRouter.put(
  '/profile',
  validate({ body: buyerProfileSchema }),
  async (req: Request, res, next) => {
    try {
      const authUser = (req as RequestWithMeta).user!;
      const body = req.body as z.infer<typeof buyerProfileSchema>;

      const updated = await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: authUser.id },
          data: { phone: body.phone },
        });

        const profile = await tx.userProfile.upsert({
          where: { userId: authUser.id },
          create: {
            userId: authUser.id,
            fullName: body.fullName,
            city: body.city,
            address: body.address,
            preferredPropertyType: body.preferredPropertyType ?? null,
            preferredLocation: body.preferredLocation,
            budgetMin: body.budgetMin,
            budgetMax: body.budgetMax,
            preferredBedrooms: body.preferredBedrooms,
            preferredFurnishing: body.preferredFurnishing,
          },
          update: {
            fullName: body.fullName,
            city: body.city,
            address: body.address,
            preferredPropertyType: body.preferredPropertyType ?? null,
            preferredLocation: body.preferredLocation,
            budgetMin: body.budgetMin,
            budgetMax: body.budgetMax,
            preferredBedrooms: body.preferredBedrooms,
            preferredFurnishing: body.preferredFurnishing,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: authUser.id,
            actorRole: authUser.role,
            action: 'BUYER_PROFILE_UPDATED',
            entityType: 'USER_PROFILE',
            entityId: profile.id,
            requestId: (req as RequestWithMeta).requestId,
          },
        });

        return profile;
      });

      return sendSuccess(
        res,
        {
          userId: authUser.id,
          email: authUser.email,
          fullName: updated.fullName,
          phone: body.phone,
          city: updated.city ?? '',
          address: updated.address ?? '',
          preferredPropertyType: updated.preferredPropertyType,
          preferredLocation: updated.preferredLocation ?? '',
          budgetMin: updated.budgetMin ? Number(updated.budgetMin) : 0,
          budgetMax: updated.budgetMax ? Number(updated.budgetMax) : 0,
          preferredBedrooms: updated.preferredBedrooms ?? 2,
          preferredFurnishing: updated.preferredFurnishing ?? 'ANY',
        },
        'Buyer profile and preferences updated successfully',
      );
    } catch (err) {
      next(err);
    }
  },
);

export default buyerRouter;
