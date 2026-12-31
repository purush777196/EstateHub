import { Prisma, PropertyCategory, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

const categoryInputSchema = z
  .enum([
    'ALL',
    'APARTMENT',
    'VILLA',
    'INDEPENDENT_HOUSE',
    'RESIDENTIAL_PLOT',
    'AGRICULTURAL_LAND',
    'COMMERCIAL',
    'OFFICE',
    'OFFICE_SPACE',
    'WAREHOUSE',
  ])
  .nullable()
  .optional()
  .transform((val): PropertyCategory | null => {
    if (!val || val === 'ALL') return null;
    if (val === 'OFFICE_SPACE') return PropertyCategory.OFFICE;
    return val as PropertyCategory;
  });

export const updateTenantProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{7,25}$/, 'Enter a valid phone number'),
    city: z.string().trim().min(2, 'Current city is required').max(100),
    address: z.string().trim().min(4, 'Current address must be at least 4 characters').max(500),
    occupation: z.string().trim().min(2, 'Occupation is required').max(120),
    employmentDetails: z
      .string()
      .trim()
      .min(2, 'Employment details are required')
      .max(300),
    preferredLocation: z
      .string()
      .trim()
      .min(2, 'Preferred rental location is required')
      .max(150),
    budgetMin: z.coerce.number().min(0, 'Minimum monthly budget cannot be negative'),
    budgetMax: z.coerce.number().min(0, 'Maximum monthly budget cannot be negative'),
    preferredPropertyType: categoryInputSchema,
    preferredFurnishing: z.enum(['ANY', 'UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED']),
    expectedMoveInDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected move-in date must be YYYY-MM-DD'),
  })
  .refine((data) => data.budgetMax >= data.budgetMin, {
    message: 'Maximum monthly budget must be greater than or equal to minimum budget',
    path: ['budgetMax'],
  });

export type UpdateTenantProfileInput = z.infer<typeof updateTenantProfileSchema>;

interface StoredTenantMetadata {
  occupation?: string;
  employmentDetails?: string;
  expectedMoveInDate?: string;
}

function parseTenantBioMetadata(
  bio: string | null | undefined,
  companyName: string | null | undefined,
): Required<StoredTenantMetadata> {
  if (bio) {
    try {
      const parsed = JSON.parse(bio) as StoredTenantMetadata;
      if (parsed && typeof parsed === 'object') {
        return {
          occupation: String(parsed.occupation ?? ''),
          employmentDetails: String(parsed.employmentDetails ?? companyName ?? ''),
          expectedMoveInDate: String(parsed.expectedMoveInDate ?? ''),
        };
      }
    } catch {
      return {
        occupation: '',
        employmentDetails: bio || companyName || '',
        expectedMoveInDate: '',
      };
    }
  }
  return {
    occupation: '',
    employmentDetails: companyName ?? '',
    expectedMoveInDate: '',
  };
}

export function calculateTenantCompletionPercent(profile: {
  fullName: string;
  phone: string;
  city: string;
  address: string;
  occupation: string;
  employmentDetails: string;
  preferredLocation: string;
  budgetMin: number;
  budgetMax: number;
  preferredPropertyType: PropertyCategory | string | null;
  expectedMoveInDate: string;
}): number {
  const checks = [
    profile.fullName.trim().length >= 2,
    profile.phone.trim().length >= 7,
    profile.city.trim().length >= 2,
    profile.address.trim().length >= 4,
    profile.occupation.trim().length >= 2,
    profile.employmentDetails.trim().length >= 2,
    profile.preferredLocation.trim().length >= 2,
    profile.budgetMax > 0 && profile.budgetMax >= profile.budgetMin,
    Boolean(profile.preferredPropertyType),
    /^\d{4}-\d{2}-\d{2}$/.test(profile.expectedMoveInDate),
  ];
  const completed = checks.filter(Boolean).length;
  return Math.round((completed / checks.length) * 100);
}

export const tenantProfileService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async getTenantProfile(userId: string) {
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
      throw ApiError.notFound('Tenant profile not found');
    }

    const meta = parseTenantBioMetadata(user.profile?.bio, user.profile?.companyName);
    const dto = {
      userId: user.id,
      email: user.email,
      fullName: user.profile?.fullName ?? '',
      phone: user.phone ?? '',
      city: user.profile?.city ?? '',
      address: user.profile?.address ?? '',
      occupation: meta.occupation,
      employmentDetails: meta.employmentDetails,
      preferredLocation: user.profile?.preferredLocation ?? '',
      budgetMin: user.profile?.budgetMin ? Number(user.profile.budgetMin) : 0,
      budgetMax: user.profile?.budgetMax ? Number(user.profile.budgetMax) : 0,
      preferredPropertyType: user.profile?.preferredPropertyType ?? null,
      preferredFurnishing: user.profile?.preferredFurnishing ?? 'ANY',
      expectedMoveInDate: meta.expectedMoveInDate,
    };

    return {
      ...dto,
      completionPercent: calculateTenantCompletionPercent(dto),
    };
  },

  async updateTenantProfile(
    userId: string,
    actorRole: UserRole,
    input: UpdateTenantProfileInput,
    requestId?: string,
  ) {
    const serializedBio = JSON.stringify({
      occupation: input.occupation,
      employmentDetails: input.employmentDetails,
      expectedMoveInDate: input.expectedMoveInDate,
    });

    try {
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
            companyName: input.employmentDetails,
            bio: serializedBio,
            preferredPropertyType: input.preferredPropertyType ?? null,
            preferredLocation: input.preferredLocation,
            budgetMin: input.budgetMin,
            budgetMax: input.budgetMax,
            preferredFurnishing: input.preferredFurnishing,
          },
          update: {
            fullName: input.fullName,
            city: input.city,
            address: input.address,
            companyName: input.employmentDetails,
            bio: serializedBio,
            preferredPropertyType: input.preferredPropertyType ?? null,
            preferredLocation: input.preferredLocation,
            budgetMin: input.budgetMin,
            budgetMax: input.budgetMax,
            preferredFurnishing: input.preferredFurnishing,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: userId,
            actorRole,
            action: 'TENANT_PROFILE_UPDATED',
            entityType: 'USER_PROFILE',
            entityId: profile.id,
            requestId,
          },
        });

        return { user, profile };
      });

      const dto = {
        userId: updated.user.id,
        email: updated.user.email,
        fullName: updated.profile.fullName,
        phone: updated.user.phone ?? '',
        city: updated.profile.city ?? '',
        address: updated.profile.address ?? '',
        occupation: input.occupation,
        employmentDetails: input.employmentDetails,
        preferredLocation: updated.profile.preferredLocation ?? '',
        budgetMin: updated.profile.budgetMin ? Number(updated.profile.budgetMin) : 0,
        budgetMax: updated.profile.budgetMax ? Number(updated.profile.budgetMax) : 0,
        preferredPropertyType: updated.profile.preferredPropertyType,
        preferredFurnishing: updated.profile.preferredFurnishing ?? 'ANY',
        expectedMoveInDate: input.expectedMoveInDate,
      };

      return {
        ...dto,
        completionPercent: calculateTenantCompletionPercent(dto),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw ApiError.conflict('Phone number is already associated with another account');
      }
      throw error;
    }
  },
};
