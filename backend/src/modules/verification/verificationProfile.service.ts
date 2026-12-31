import { Prisma, type UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const updateVerificationProfileSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(150),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{7,25}$/, 'Enter a valid phone number'),
    city: z.string().trim().min(2, 'City is required').max(100),
    state: z.string().trim().min(2, 'State is required').max(100).optional(),
    address: z.string().trim().min(4, 'Address must be at least 4 characters').max(500).optional(),
    avatarUrl: z
      .string()
      .trim()
      .url('Avatar URL must be a valid URL')
      .max(500)
      .nullable()
      .optional(),
    department: z.string().trim().min(2).max(120).optional(),
    designation: z.string().trim().min(2).max(120).optional(),
    employeeCode: z.string().trim().min(2).max(60).optional(),
    jurisdiction: z.string().trim().min(2).max(150).optional(),
  })
  .strict();

export type UpdateVerificationProfileInput = z.infer<typeof updateVerificationProfileSchema>;

interface StoredOfficerMetadata {
  department?: string;
  designation?: string;
  employeeCode?: string;
  jurisdiction?: string;
}

function parseOfficerMetadata(bio: string | null | undefined): Required<StoredOfficerMetadata> {
  if (bio) {
    try {
      const parsed = JSON.parse(bio) as StoredOfficerMetadata;
      if (parsed && typeof parsed === 'object') {
        return {
          department: String(parsed.department ?? ''),
          designation: String(parsed.designation ?? ''),
          employeeCode: String(parsed.employeeCode ?? ''),
          jurisdiction: String(parsed.jurisdiction ?? ''),
        };
      }
    } catch {
      return {
        department: '',
        designation: bio,
        employeeCode: '',
        jurisdiction: '',
      };
    }
  }
  return {
    department: '',
    designation: '',
    employeeCode: '',
    jurisdiction: '',
  };
}

export function calculateOfficerCompletionPercent(profile: {
  fullName: string;
  phone: string;
  city: string;
  state: string;
  address: string;
  department: string;
  designation: string;
  employeeCode: string;
  jurisdiction: string;
}): number {
  const checks = [
    profile.fullName.trim().length >= 2,
    profile.phone.trim().length >= 7,
    profile.city.trim().length >= 2,
    profile.state.trim().length >= 2,
    profile.address.trim().length >= 4,
    profile.department.trim().length >= 2,
    profile.designation.trim().length >= 2,
    profile.employeeCode.trim().length >= 2,
    profile.jurisdiction.trim().length >= 2,
  ];
  const completed = checks.filter(Boolean).length;
  return Math.round((completed / checks.length) * 100);
}

export const verificationProfileService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        profile: true,
      },
    });

    if (!user) {
      throw ApiError.notFound('Verification officer profile not found');
    }

    const meta = parseOfficerMetadata(user.profile?.bio);
    const dto = {
      userId: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      fullName: user.profile?.fullName ?? '',
      phone: user.phone ?? '',
      city: user.profile?.city ?? '',
      state: user.profile?.state ?? '',
      address: user.profile?.address ?? '',
      avatarUrl: user.profile?.avatarUrl ?? null,
      department: meta.department,
      designation: meta.designation,
      employeeCode: meta.employeeCode,
      jurisdiction: meta.jurisdiction,
    };

    return {
      ...dto,
      completionPercent: calculateOfficerCompletionPercent(dto),
    };
  },

  async updateProfile(
    userId: string,
    actorRole: UserRole,
    input: UpdateVerificationProfileInput,
    requestId?: string,
  ) {
    const serializedBio = JSON.stringify({
      department: input.department ?? '',
      designation: input.designation ?? '',
      employeeCode: input.employeeCode ?? '',
      jurisdiction: input.jurisdiction ?? '',
    });

    try {
      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: userId },
          data: { phone: input.phone },
          select: { id: true, email: true, phone: true, role: true, status: true },
        });

        const profile = await tx.userProfile.upsert({
          where: { userId },
          create: {
            userId,
            fullName: input.fullName,
            city: input.city,
            state: input.state ?? null,
            address: input.address ?? null,
            avatarUrl: input.avatarUrl ?? null,
            bio: serializedBio,
          },
          update: {
            fullName: input.fullName,
            city: input.city,
            state: input.state ?? null,
            address: input.address ?? null,
            avatarUrl: input.avatarUrl ?? null,
            bio: serializedBio,
          },
        });

        await tx.auditLog.create({
          data: {
            actorId: userId,
            actorRole,
            action: 'VERIFICATION_PROFILE_UPDATED',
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
        role: updated.user.role,
        status: updated.user.status,
        fullName: updated.profile.fullName,
        phone: updated.user.phone ?? '',
        city: updated.profile.city ?? '',
        state: updated.profile.state ?? '',
        address: updated.profile.address ?? '',
        avatarUrl: updated.profile.avatarUrl ?? null,
        department: input.department ?? '',
        designation: input.designation ?? '',
        employeeCode: input.employeeCode ?? '',
        jurisdiction: input.jurisdiction ?? '',
      };

      return {
        ...dto,
        completionPercent: calculateOfficerCompletionPercent(dto),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw ApiError.conflict('Phone number is already associated with another account');
      }
      throw error;
    }
  },
};
