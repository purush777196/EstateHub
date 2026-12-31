import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const projectIdParamSchema = z.object({
  id: z.string().uuid('Invalid project ID'),
});

export const projectStatusEnum = z.enum(['PLANNED', 'ONGOING', 'COMPLETED', 'ON_HOLD']);

export const builderProjectSchema = z.object({
  name: z.string().trim().min(2, 'Enter project name').max(200),
  location: z.string().trim().min(2, 'Enter project location').max(200),
  description: z.string().trim().min(10, 'Enter project description').max(3000),
  projectType: z.enum(['RESIDENTIAL', 'COMMERCIAL', 'MIXED_USE', 'VILLA_COMMUNITY', 'PLOTTED']),
  totalUnits: z.number().int().positive('Total units must be greater than zero').max(100000),
  expectedCompletionDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
}).strict();

export const builderProjectUpdateSchema = builderProjectSchema.partial().extend({
  status: projectStatusEnum.optional(),
}).strict();

export type BuilderProjectInput = z.infer<typeof builderProjectSchema>;
export type BuilderProjectUpdateInput = z.infer<typeof builderProjectUpdateSchema>;

interface BuilderProjectMetadata extends BuilderProjectInput {
  status: z.infer<typeof projectStatusEnum>;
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
      status: meta.status ?? 'PLANNED',
      updatedAt: log.createdAt,
    };
  });
}

export async function getBuilderProject(builderId: string, projectId: string) {
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: builderId, entityType: 'BUILDER_PROJECT', entityId: projectId },
    orderBy: { createdAt: 'desc' },
  });
  if (!latest) {
    throw ApiError.notFound('Project not found');
  }
  const meta = (latest.metadata ?? {}) as BuilderProjectMetadata;
  return { id: projectId, ...meta, status: meta.status ?? 'PLANNED', updatedAt: latest.createdAt };
}

export async function createBuilderProject(builderId: string, input: BuilderProjectInput) {
  const id = randomUUID();
  const metadata: BuilderProjectMetadata = { ...input, status: 'PLANNED' };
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

export async function updateBuilderProject(
  builderId: string,
  projectId: string,
  input: BuilderProjectUpdateInput,
) {
  const existing = await getBuilderProject(builderId, projectId);
  const { id: _id, updatedAt: _updatedAt, ...rest } = existing;
  const merged: BuilderProjectMetadata = { ...rest, ...input };
  const updated = await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'PROJECT_UPDATED',
      entityType: 'BUILDER_PROJECT',
      entityId: projectId,
      metadata: merged as object,
    },
  });
  return { id: projectId, ...merged, updatedAt: updated.createdAt };
}
