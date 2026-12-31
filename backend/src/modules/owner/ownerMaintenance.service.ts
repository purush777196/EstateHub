import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const maintenanceStatusEnum = z.enum([
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CANCELLED',
]);

export type MaintenanceStatus = z.infer<typeof maintenanceStatusEnum>;

export const maintenanceIdParamSchema = z.object({
  id: z.string().uuid('Invalid maintenance request ID'),
});

export const assignMaintenanceSchema = z.object({
  assignedTo: z.string().trim().min(2, 'Enter personnel name').max(150),
  contactPhone: z.string().trim().max(30).optional(),
}).strict();

export const updateMaintenanceStatusSchema = z.object({
  status: maintenanceStatusEnum,
  note: z.string().trim().max(500).optional(),
}).strict();

const VALID_TRANSITIONS: Record<MaintenanceStatus, MaintenanceStatus[]> = {
  OPEN: ['ASSIGNED', 'IN_PROGRESS', 'CANCELLED'],
  ASSIGNED: ['IN_PROGRESS', 'RESOLVED', 'CANCELLED'],
  IN_PROGRESS: ['RESOLVED', 'CANCELLED'],
  RESOLVED: [],
  CANCELLED: [],
};

interface MaintenanceMetadata {
  status?: MaintenanceStatus;
  title?: string;
  propertyTitle?: string;
  assignedTo?: string | null;
  contactPhone?: string | null;
  note?: string | null;
}

export async function listOwnerMaintenance(ownerId: string) {
  const logs = await prisma.auditLog.findMany({
    where: {
      actorId: ownerId,
      entityType: 'MAINTENANCE_REQUEST',
    },
    orderBy: { createdAt: 'desc' },
  });

  const latestByEntity = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!latestByEntity.has(log.entityId)) {
      latestByEntity.set(log.entityId, log);
    }
  }

  return Array.from(latestByEntity.values()).map(log => {
    const meta = (log.metadata ?? {}) as MaintenanceMetadata;
    return {
      id: log.entityId,
      title: meta.title ?? 'Maintenance Request',
      propertyTitle: meta.propertyTitle ?? '',
      status: meta.status ?? 'OPEN',
      assignedTo: meta.assignedTo ?? null,
      contactPhone: meta.contactPhone ?? null,
      note: meta.note ?? null,
      updatedAt: log.createdAt,
    };
  });
}

async function getLatestRequest(ownerId: string, requestId: string) {
  const latest = await prisma.auditLog.findFirst({
    where: {
      actorId: ownerId,
      entityType: 'MAINTENANCE_REQUEST',
      entityId: requestId,
    },
    orderBy: { createdAt: 'desc' },
  });
  if (!latest) {
    throw ApiError.notFound('Maintenance request not found for your properties');
  }
  return {
    log: latest,
    meta: (latest.metadata ?? {}) as MaintenanceMetadata,
  };
}

export async function assignMaintenance(
  ownerId: string,
  requestId: string,
  input: z.infer<typeof assignMaintenanceSchema>,
) {
  const { meta } = await getLatestRequest(ownerId, requestId);
  const currentStatus = meta.status ?? 'OPEN';
  if (!VALID_TRANSITIONS[currentStatus].includes('ASSIGNED') && currentStatus !== 'ASSIGNED') {
    throw ApiError.conflict(`Cannot assign maintenance request in ${currentStatus} status`);
  }

  const updatedMeta: MaintenanceMetadata = {
    ...meta,
    status: 'ASSIGNED',
    assignedTo: input.assignedTo,
    contactPhone: input.contactPhone ?? null,
  };

  await prisma.auditLog.create({
    data: {
      actorId: ownerId,
      actorRole: 'PROPERTY_OWNER',
      action: 'MAINTENANCE_ASSIGNED',
      entityType: 'MAINTENANCE_REQUEST',
      entityId: requestId,
      metadata: updatedMeta as object,
    },
  });

  return {
    id: requestId,
    status: 'ASSIGNED' as const,
    assignedTo: input.assignedTo,
    contactPhone: input.contactPhone ?? null,
  };
}

export async function updateMaintenanceStatus(
  ownerId: string,
  requestId: string,
  input: z.infer<typeof updateMaintenanceStatusSchema>,
) {
  const { meta } = await getLatestRequest(ownerId, requestId);
  const currentStatus = meta.status ?? 'OPEN';
  if (!VALID_TRANSITIONS[currentStatus].includes(input.status)) {
    throw ApiError.conflict(`Invalid status transition from ${currentStatus} to ${input.status}`);
  }

  const updatedMeta: MaintenanceMetadata = {
    ...meta,
    status: input.status,
    note: input.note ?? meta.note ?? null,
  };

  await prisma.auditLog.create({
    data: {
      actorId: ownerId,
      actorRole: 'PROPERTY_OWNER',
      action: `MAINTENANCE_${input.status}`,
      entityType: 'MAINTENANCE_REQUEST',
      entityId: requestId,
      metadata: updatedMeta as object,
    },
  });

  return {
    id: requestId,
    status: input.status,
    assignedTo: meta.assignedTo ?? null,
    note: updatedMeta.note,
  };
}
