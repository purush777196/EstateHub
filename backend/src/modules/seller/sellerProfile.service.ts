import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(150),
  phone: z.string().trim().max(30).regex(/^\+?[\d ()-]+$/, 'Enter a valid contact number')
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, '')), 'Use 7 to 15 digits'),
  companyName: z.string().trim().max(180),
  sellerType: z.enum(['Individual', 'Agent', 'Builder', 'Company']),
  address: z.string().trim().max(500),
  city: z.string().trim().max(100),
  state: z.string().trim().max(100),
  avatarUrl: z.union([z.literal(''), z.string().trim().max(500).url().regex(/^https:\/\//i)]),
  bio: z.string().trim().max(2000),
}).strict();

const select = {
  phone: true,
  profile: { select: {
    fullName: true, companyName: true, sellerType: true, address: true,
    city: true, state: true, avatarUrl: true, bio: true,
  } },
} as const;

const seller = (id: string) => ({ id, role: 'SELLER', archivedAt: null, status: 'ACTIVE' } as const);

function serialize({ phone, profile }: Prisma.UserGetPayload<{ select: typeof select }>) {
  return {
    phone: phone ?? '',
    fullName: profile?.fullName ?? '',
    companyName: profile?.companyName ?? '',
    sellerType: profile?.sellerType ?? '',
    address: profile?.address ?? '',
    city: profile?.city ?? '',
    state: profile?.state ?? '',
    avatarUrl: profile?.avatarUrl ?? '',
    bio: profile?.bio ?? '',
  };
}

export async function getProfile(id: string) {
  const user = await prisma.user.findUnique({ where: seller(id), select });
  if (!user) throw ApiError.forbidden('Active seller account required');
  return serialize(user);
}

export async function updateProfile(id: string, input: z.infer<typeof profileSchema>) {
  const { phone, ...profile } = input;
  try {
    return serialize(await prisma.user.update({
      where: seller(id),
      data: { phone, profile: { upsert: { create: profile, update: profile } } },
      select,
    }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw ApiError.conflict('Contact number already in use');
      if (error.code === 'P2025') throw ApiError.forbidden('Active seller account required');
    }
    throw error;
  }
}
