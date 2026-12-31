import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const ownerProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(150),
  phone: z.string().trim().max(30).regex(/^\+?[\d ()-]+$/, 'Enter a valid contact number')
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, '')), 'Use 7 to 15 digits'),
  companyName: z.string().trim().max(180).default(''),
  reraId: z.string().trim().max(100).default(''),
  address: z.string().trim().max(500).default(''),
  city: z.string().trim().max(100).default(''),
  state: z.string().trim().max(100).default(''),
  avatarUrl: z.union([z.literal(''), z.string().trim().max(500).url().regex(/^https:\/\//i)]).default(''),
  bio: z.string().trim().max(2000).default(''),
}).strict();

const select = {
  phone: true,
  email: true,
  profile: {
    select: {
      fullName: true,
      companyName: true,
      reraId: true,
      address: true,
      city: true,
      state: true,
      avatarUrl: true,
      bio: true,
    },
  },
} as const;

const owner = (id: string) => ({ id, role: 'PROPERTY_OWNER', archivedAt: null, status: 'ACTIVE' } as const);

function serialize({ phone, profile }: Prisma.UserGetPayload<{ select: typeof select }>) {
  return {
    phone: phone ?? '',
    fullName: profile?.fullName ?? '',
    companyName: profile?.companyName ?? '',
    reraId: profile?.reraId ?? '',
    address: profile?.address ?? '',
    city: profile?.city ?? '',
    state: profile?.state ?? '',
    avatarUrl: profile?.avatarUrl ?? '',
    bio: profile?.bio ?? '',
  };
}

export async function getOwnerProfile(id: string) {
  const user = await prisma.user.findUnique({ where: owner(id), select });
  if (!user) throw ApiError.forbidden('Active property owner account required');
  return serialize(user);
}

export async function upsertOwnerProfile(id: string, input: z.infer<typeof ownerProfileSchema>) {
  const { phone, ...profile } = input;
  try {
    return serialize(await prisma.user.update({
      where: owner(id),
      data: { phone, profile: { upsert: { create: profile, update: profile } } },
      select,
    }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw ApiError.conflict('Contact number already in use');
      if (error.code === 'P2025') throw ApiError.forbidden('Active property owner account required');
    }
    throw error;
  }
}
