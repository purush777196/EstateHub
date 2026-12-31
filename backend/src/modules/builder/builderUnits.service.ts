import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { getBuilderProject } from './builderProjects.service.js';

export const unitParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
});

export const unitItemParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
  unitId: z.string().uuid('Invalid unit ID'),
});

export const unitStatusEnum = z.enum(['AVAILABLE', 'RESERVED', 'SOLD']);

export const unitSchema = z.object({
  unitNumber: z.string().trim().min(1, 'Enter unit number').max(40),
  towerId: z.string().uuid('Invalid tower ID').optional(),
  towerName: z.string().trim().min(1, 'Enter tower name').max(100),
  floorNumber: z.number().int().min(-5).max(200),
  unitType: z.string().trim().min(1, 'Enter unit type (e.g., 2BHK)').max(40),
  areaSqFt: z.number().finite().positive('Area must be positive').max(100000),
  price: z.number().finite().positive('Price must be positive').max(9999999999999.99),
  status: unitStatusEnum.default('AVAILABLE'),
}).strict();

export const unitUpdateSchema = unitSchema.partial().strict();

export type UnitInput = z.infer<typeof unitSchema>;
export type UnitUpdateInput = z.infer<typeof unitUpdateSchema>;

interface UnitMetadata extends UnitInput {
  projectId: string;
  deleted?: boolean;
}

export async function listProjectUnits(builderId: string, projectId: string) {
  await getBuilderProject(builderId, projectId);
  const logs = await prisma.auditLog.findMany({
    where: { actorId: builderId, entityType: 'BUILDER_UNIT' },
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
      const meta = (log.metadata ?? {}) as UnitMetadata;
      return { id: log.entityId, ...meta };
    })
    .filter(u => u.projectId === projectId && !u.deleted);
}

async function getLatestUnit(builderId: string, projectId: string, unitId: string) {
  await getBuilderProject(builderId, projectId);
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: builderId, entityType: 'BUILDER_UNIT', entityId: unitId },
    orderBy: { createdAt: 'desc' },
  });
  const meta = (latest?.metadata ?? {}) as UnitMetadata;
  if (!latest || meta.projectId !== projectId || meta.deleted) {
    throw ApiError.notFound('Apartment unit not found');
  }
  return meta;
}

export async function createProjectUnit(
  builderId: string,
  projectId: string,
  input: UnitInput,
) {
  const units = await listProjectUnits(builderId, projectId);
  const duplicate = units.find(
    u => u.unitNumber.toLowerCase() === input.unitNumber.toLowerCase(),
  );
  if (duplicate) {
    throw ApiError.conflict(`Unit number ${input.unitNumber} already exists in this project`);
  }

  const id = randomUUID();
  const meta: UnitMetadata = { ...input, projectId, deleted: false };
  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'UNIT_CREATED',
      entityType: 'BUILDER_UNIT',
      entityId: id,
      metadata: meta as object,
    },
  });
  return { id, ...meta };
}

export async function updateProjectUnit(
  builderId: string,
  projectId: string,
  unitId: string,
  input: UnitUpdateInput,
) {
  const existing = await getLatestUnit(builderId, projectId, unitId);
  if (input.unitNumber && input.unitNumber.toLowerCase() !== existing.unitNumber.toLowerCase()) {
    const units = await listProjectUnits(builderId, projectId);
    const duplicate = units.find(
      u => u.id !== unitId && u.unitNumber.toLowerCase() === input.unitNumber!.toLowerCase(),
    );
    if (duplicate) {
      throw ApiError.conflict(`Unit number ${input.unitNumber} already exists in this project`);
    }
  }

  const merged: UnitMetadata = { ...existing, ...input, projectId, deleted: false };
  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'UNIT_UPDATED',
      entityType: 'BUILDER_UNIT',
      entityId: unitId,
      metadata: merged as object,
    },
  });
  return { id: unitId, ...merged };
}

export async function deleteProjectUnit(builderId: string, projectId: string, unitId: string) {
  const existing = await getLatestUnit(builderId, projectId, unitId);
  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'UNIT_DELETED',
      entityType: 'BUILDER_UNIT',
      entityId: unitId,
      metadata: { ...existing, deleted: true } as object,
    },
  });
  return { id: unitId, deleted: true };
}
