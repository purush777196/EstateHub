import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

declare global {
  var __estatehubPrisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  globalThis.__estatehubPrisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalThis.__estatehubPrisma = prisma;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
