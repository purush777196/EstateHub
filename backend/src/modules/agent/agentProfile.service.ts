import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const agentProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(150),
  phone: z.string().trim().max(30).regex(/^\+?[\d ()-]+$/, 'Enter a valid contact number')
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, '')), 'Use 7 to 15 digits'),
  qualifications: z.string().trim().max(2000).default(''),
  companyName: z.string().trim().max(180).default(''),
  reraId: z.string().trim().max(100).default(''),
  city: z.string().trim().max(100).default(''),
  state: z.string().trim().max(100).default(''),
  avatarUrl: z.union([z.literal(''), z.string().trim().max(500).url().regex(/^https:\/\//i)]).default(''),
}).strict();

const select = {
  phone: true,
  email: true,
  profile: {
    select: {
      fullName: true,
      bio: true,
      companyName: true,
      reraId: true,
      city: true,
      state: true,
      avatarUrl: true,
    },
  },
} as const;

const agent = (id: string) => ({ id, role: 'AGENT', status: 'ACTIVE', archivedAt: null } as const);

function serialize({ phone, email, profile }: Prisma.UserGetPayload<{ select: typeof select }>) {
  return {
    email,
    phone: phone ?? '',
    fullName: profile?.fullName ?? '',
    qualifications: profile?.bio ?? '',
    companyName: profile?.companyName ?? '',
    reraId: profile?.reraId ?? '',
    city: profile?.city ?? '',
    state: profile?.state ?? '',
    avatarUrl: profile?.avatarUrl ?? '',
  };
}

export async function getAgentProfile(id: string) {
  const user = await prisma.user.findUnique({ where: agent(id), select });
  if (!user) throw ApiError.forbidden('Active agent account required');
  return serialize(user);
}

export async function updateAgentProfile(id: string, input: z.infer<typeof agentProfileSchema>) {
  const { phone, qualifications, ...rest } = input;
  const profile = { ...rest, bio: qualifications };
  try {
    return serialize(await prisma.user.update({
      where: agent(id),
      data: { phone, profile: { upsert: { create: profile, update: profile } } },
      select,
    }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') throw ApiError.conflict('Contact number already in use');
      if (error.code === 'P2025') throw ApiError.forbidden('Active agent account required');
    }
    throw error;
  }
}
