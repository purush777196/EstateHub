import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';

export const builderProjectSchema = z.object({
  name: z.string().trim().min(2, 'Enter project name').max(200),
  location: z.string().trim().min(2, 'Enter project location').max(200),
  description: z.string().trim().min(10, 'Enter project description').max(3000),
  projectType: z.enum(['RESIDENTIAL', 'COMMERCIAL', 'MIXED_USE', 'VILLA_COMMUNITY', 'PLOTTED']),
  totalUnits: z.number().int().positive('Total units must be greater than zero').max(100000),
  expectedCompletionDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
}).strict();

export type BuilderProjectInput = z.infer<typeof builderProjectSchema>;

interface BuilderProjectMetadata extends BuilderProjectInput {
  status: 'PLANNING' | 'UNDER_CONSTRUCTION' | 'COMPLETED';
}

export async function listBuilderProjects(builderId: string) {
  const logs = await prisma.auditLog.findMany({
    where: { actorId: builderId, entityType: 'BUILDER_PROJECT' },
    orderBy: { createdAt: 'desc' },
  });

  const latestById = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!latestById.has(log.entityId)) {
      latestById.set(log.entityId, log);
    }
  }

  return Array.from(latestById.values()).map(log => {
    const meta = (log.metadata ?? {}) as BuilderProjectMetadata;
    return {
      id: log.entityId,
      ...meta,
      status: meta.status ?? 'PLANNING',
      updatedAt: log.createdAt,
    };
  });
}

export async function createBuilderProject(builderId: string, input: BuilderProjectInput) {
  const id = randomUUID();
  const metadata: BuilderProjectMetadata = { ...input, status: 'PLANNING' };
  const created = await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'PROJECT_CREATED',
      entityType: 'BUILDER_PROJECT',
      entityId: id,
      metadata: metadata as object,
    },
  });
  return { id, ...metadata, updatedAt: created.createdAt };
}
