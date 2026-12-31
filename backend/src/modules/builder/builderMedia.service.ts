import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { getBuilderProject } from './builderProjects.service.js';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const mediaParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
});

export const mediaDeleteParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
  mediaId: z.string().uuid('Invalid media ID'),
});

export const addProjectMediaSchema = z.object({
  url: z.string().trim().min(1).max(2000000),
  caption: z.string().trim().max(200).default(''),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_IMAGE_SIZE_BYTES, 'Image must be 5 MB or smaller'),
}).strict();

export type AddProjectMediaInput = z.infer<typeof addProjectMediaSchema>;

interface ProjectMediaMetadata extends AddProjectMediaInput {
  projectId: string;
  deleted?: boolean;
}

export async function listProjectMedia(builderId: string, projectId: string) {
  await getBuilderProject(builderId, projectId);
  const logs = await prisma.auditLog.findMany({
    where: { actorId: builderId, entityType: 'BUILDER_PROJECT_MEDIA' },
    orderBy: { createdAt: 'desc' },
  });

  const latestById = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!latestById.has(log.entityId)) {
      latestById.set(log.entityId, log);
    }
  }

  return Array.from(latestById.values())
    .map(log => {
      const meta = (log.metadata ?? {}) as ProjectMediaMetadata;
      return { id: log.entityId, ...meta, createdAt: log.createdAt };
    })
    .filter(item => item.projectId === projectId && !item.deleted);
}

export async function addProjectMedia(
  builderId: string,
  projectId: string,
  input: AddProjectMediaInput,
) {
  await getBuilderProject(builderId, projectId);
  const mediaId = randomUUID();
  const metadata: ProjectMediaMetadata = { ...input, projectId, deleted: false };
  const created = await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'PROJECT_MEDIA_ADDED',
      entityType: 'BUILDER_PROJECT_MEDIA',
      entityId: mediaId,
      metadata: metadata as object,
    },
  });
  return { id: mediaId, ...metadata, createdAt: created.createdAt };
}

export async function deleteProjectMedia(builderId: string, projectId: string, mediaId: string) {
  await getBuilderProject(builderId, projectId);
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: builderId, entityType: 'BUILDER_PROJECT_MEDIA', entityId: mediaId },
    orderBy: { createdAt: 'desc' },
  });
  const meta = (latest?.metadata ?? {}) as ProjectMediaMetadata;
  if (!latest || meta.projectId !== projectId || meta.deleted) {
    throw ApiError.notFound('Project image not found');
  }

  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'PROJECT_MEDIA_DELETED',
      entityType: 'BUILDER_PROJECT_MEDIA',
      entityId: mediaId,
      metadata: { ...meta, deleted: true } as object,
    },
  });
  return { id: mediaId, deleted: true };
}
