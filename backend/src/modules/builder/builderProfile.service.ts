import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const builderProfileSchema = z.object({
  companyName: z.string().trim().min(2, 'Enter company name').max(180),
  email: z.string().trim().email('Enter a valid email').max(255).optional(),
  phone: z.string().trim().max(30).regex(/^\+?[\d ()-]+$/, 'Enter a valid contact number')
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, '')), 'Use 7 to 15 digits'),
  address: z.string().trim().max(500).default(''),
  city: z.string().trim().max(100).default(''),
  state: z.string().trim().max(100).default(''),
  reraId: z.string().trim().max(100).default(''),
  logoUrl: z.union([z.literal(''), z.string().trim().max(500).url().regex(/^https:\/\//i)]).default(''),
  bio: z.string().trim().max(2000).default(''),
}).strict();

const select = {
  email: true,
  phone: true,
  profile: {
    select: {
      fullName: true,
      companyName: true,
      address: true,
      city: true,
      state: true,
      reraId: true,
      avatarUrl: true,
      bio: true,
    },
  },
} as const;

const builder = (id: string) => ({ id, role: 'BUILDER', status: 'ACTIVE', archivedAt: null } as const);

function serialize({ email, phone, profile }: Prisma.UserGetPayload<{ select: typeof select }>) {
  return {
    email,
    phone: phone ?? '',
    companyName: profile?.companyName ?? profile?.fullName ?? '',
    address: profile?.address ?? '',
    city: profile?.city ?? '',
    state: profile?.state ?? '',
    reraId: profile?.reraId ?? '',
    logoUrl: profile?.avatarUrl ?? '',
    bio: profile?.bio ?? '',
  };
}

export async function getBuilderProfile(id: string) {
  const user = await prisma.user.findUnique({ where: builder(id), select });
  if (!user) throw ApiError.forbidden('Active builder account required');
  return serialize(user);
}

export async function updateBuilderProfile(id: string, input: z.infer<typeof builderProfileSchema>) {
  const { email, phone, logoUrl, ...rest } = input;
  const profile = {
    ...rest,
    fullName: rest.companyName,
    avatarUrl: logoUrl,
  };
  try {
    return serialize(await prisma.user.update({
      where: builder(id),
      data: {
        ...(email ? { email } : {}),
        phone,
        profile: { upsert: { create: profile, update: profile } },
      },
      select,
    }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw ApiError.conflict('Email or contact number already in use');
      if (error.code === 'P2025') throw ApiError.forbidden('Active builder account required');
    }
    throw error;
  }
}
