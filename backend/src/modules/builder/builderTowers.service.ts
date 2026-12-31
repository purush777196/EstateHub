import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { getBuilderProject } from './builderProjects.service.js';

export const towerParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
});

export const towerItemParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
  towerId: z.string().uuid('Invalid tower ID'),
});

export const floorItemParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
  towerId: z.string().uuid('Invalid tower ID'),
  floorNumber: z.coerce.number().int().min(-5).max(200),
});

export const towerSchema = z.object({
  name: z.string().trim().min(1, 'Enter tower/block name').max(100),
  floors: z.array(z.number().int().min(-5).max(200)).default([]),
}).strict();

export const floorSchema = z.object({
  floorNumber: z.number().int().min(-5).max(200),
}).strict();

interface TowerMetadata {
  projectId: string;
  name: string;
  floors: number[];
  deleted?: boolean;
}

export async function listProjectTowers(builderId: string, projectId: string) {
  await getBuilderProject(builderId, projectId);
  const logs = await prisma.auditLog.findMany({
    where: { actorId: builderId, entityType: 'BUILDER_TOWER' },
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
      const meta = (log.metadata ?? {}) as TowerMetadata;
      return { id: log.entityId, ...meta, floors: [...(meta.floors ?? [])].sort((a, b) => a - b) };
    })
    .filter(t => t.projectId === projectId && !t.deleted);
}

async function getLatestTower(builderId: string, projectId: string, towerId: string) {
  await getBuilderProject(builderId, projectId);
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: builderId, entityType: 'BUILDER_TOWER', entityId: towerId },
    orderBy: { createdAt: 'desc' },
  });
  const meta = (latest?.metadata ?? {}) as TowerMetadata;
  if (!latest || meta.projectId !== projectId || meta.deleted) {
    throw ApiError.notFound('Tower or block not found');
  }
  return meta;
}

async function hasDependentUnits(builderId: string, towerId: string, floorNumber?: number) {
  const unitLogs = await prisma.auditLog.findMany({
    where: { actorId: builderId, entityType: 'BUILDER_UNIT' },
    orderBy: { createdAt: 'desc' },
  });
  const latestById = new Map<string, (typeof unitLogs)[number]>();
  for (const log of unitLogs) {
    if (!latestById.has(log.entityId)) latestById.set(log.entityId, log);
  }
  return Array.from(latestById.values()).some(log => {
    const meta = (log.metadata ?? {}) as { towerId?: string; floorNumber?: number; deleted?: boolean };
    if (meta.deleted || meta.towerId !== towerId) return false;
    return floorNumber === undefined ? true : meta.floorNumber === floorNumber;
  });
}

export async function createProjectTower(
  builderId: string,
  projectId: string,
  input: z.infer<typeof towerSchema>,
) {
  await getBuilderProject(builderId, projectId);
  const id = randomUUID();
  const uniqueFloors = Array.from(new Set(input.floors)).sort((a, b) => a - b);
  const meta: TowerMetadata = { projectId, name: input.name, floors: uniqueFloors, deleted: false };

  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'TOWER_CREATED',
      entityType: 'BUILDER_TOWER',
      entityId: id,
      metadata: meta as object,
    },
  });
  return { id, ...meta };
}

export async function addTowerFloor(
  builderId: string,
  projectId: string,
  towerId: string,
  floorNumber: number,
) {
  const existing = await getLatestTower(builderId, projectId, towerId);
  if (existing.floors.includes(floorNumber)) {
    throw ApiError.conflict(`Floor ${floorNumber} already exists in ${existing.name}`);
  }
  const updated: TowerMetadata = {
    ...existing,
    floors: [...existing.floors, floorNumber].sort((a, b) => a - b),
  };
  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'FLOOR_ADDED',
      entityType: 'BUILDER_TOWER',
      entityId: towerId,
      metadata: updated as object,
    },
  });
  return { id: towerId, ...updated };
}

export async function deleteTowerFloor(
  builderId: string,
  projectId: string,
  towerId: string,
  floorNumber: number,
) {
  const existing = await getLatestTower(builderId, projectId, towerId);
  if (!existing.floors.includes(floorNumber)) {
    throw ApiError.notFound(`Floor ${floorNumber} not found`);
  }
  if (await hasDependentUnits(builderId, towerId, floorNumber)) {
    throw ApiError.conflict(`Cannot delete floor ${floorNumber} while apartment units exist on it`);
  }
  const updated: TowerMetadata = {
    ...existing,
    floors: existing.floors.filter(f => f !== floorNumber),
  };
  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'FLOOR_DELETED',
      entityType: 'BUILDER_TOWER',
      entityId: towerId,
      metadata: updated as object,
    },
  });
  return { id: towerId, ...updated };
}

export async function deleteProjectTower(builderId: string, projectId: string, towerId: string) {
  const existing = await getLatestTower(builderId, projectId, towerId);
  if (await hasDependentUnits(builderId, towerId)) {
    throw ApiError.conflict('Cannot delete tower while dependent apartment units exist');
  }
  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'TOWER_DELETED',
      entityType: 'BUILDER_TOWER',
      entityId: towerId,
      metadata: { ...existing, deleted: true } as object,
    },
  });
  return { id: towerId, deleted: true };
}
