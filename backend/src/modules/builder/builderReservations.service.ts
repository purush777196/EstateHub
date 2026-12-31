import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { getBuilderProject } from './builderProjects.service.js';
import { listProjectUnits, updateProjectUnit } from './builderUnits.service.js';

export const reservationParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
});

export const reservationItemParamsSchema = z.object({
  projectId: z.string().uuid('Invalid project ID'),
  reservationId: z.string().uuid('Invalid reservation ID'),
});

export const reservationSchema = z.object({
  unitId: z.string().uuid('Invalid unit ID'),
  clientName: z.string().trim().min(2, 'Enter client name').max(150),
  clientContact: z.string().trim().max(100).default(''),
  bookingDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  bookingAmount: z.number().finite().positive('Booking amount must be positive').max(9999999999999.99),
}).strict();

export type ReservationInput = z.infer<typeof reservationSchema>;

interface ReservationMetadata extends ReservationInput {
  projectId: string;
  unitNumber: string;
  status: 'ACTIVE' | 'CANCELLED';
}

export async function listProjectReservations(builderId: string, projectId: string) {
  await getBuilderProject(builderId, projectId);
  const logs = await prisma.auditLog.findMany({
    where: { actorId: builderId, entityType: 'BUILDER_RESERVATION' },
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
      const meta = (log.metadata ?? {}) as ReservationMetadata;
      return { id: log.entityId, ...meta, updatedAt: log.createdAt };
    })
    .filter(r => r.projectId === projectId);
}

export async function createProjectReservation(
  builderId: string,
  projectId: string,
  input: ReservationInput,
) {
  const units = await listProjectUnits(builderId, projectId);
  const unit = units.find(u => u.id === input.unitId);
  if (!unit) {
    throw ApiError.notFound('Apartment unit not found in this project');
  }
  if (unit.status !== 'AVAILABLE') {
    throw ApiError.conflict(`Unit ${unit.unitNumber} is not available (current status: ${unit.status})`);
  }

  const reservations = await listProjectReservations(builderId, projectId);
  const existingActive = reservations.find(
    r => r.unitId === input.unitId && r.status === 'ACTIVE',
  );
  if (existingActive) {
    throw ApiError.conflict(`Unit ${unit.unitNumber} already has an active reservation`);
  }

  const id = randomUUID();
  const meta: ReservationMetadata = {
    ...input,
    projectId,
    unitNumber: unit.unitNumber,
    status: 'ACTIVE',
  };

  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'UNIT_RESERVED',
      entityType: 'BUILDER_RESERVATION',
      entityId: id,
      metadata: meta as object,
    },
  });

  await updateProjectUnit(builderId, projectId, input.unitId, { status: 'RESERVED' });
  return { id, ...meta };
}

export async function cancelProjectReservation(
  builderId: string,
  projectId: string,
  reservationId: string,
) {
  await getBuilderProject(builderId, projectId);
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: builderId, entityType: 'BUILDER_RESERVATION', entityId: reservationId },
    orderBy: { createdAt: 'desc' },
  });
  const meta = (latest?.metadata ?? {}) as ReservationMetadata;
  if (!latest || meta.projectId !== projectId) {
    throw ApiError.notFound('Reservation not found');
  }
  if (meta.status === 'CANCELLED') {
    throw ApiError.conflict('Reservation is already cancelled');
  }

  const cancelled: ReservationMetadata = { ...meta, status: 'CANCELLED' };
  await prisma.auditLog.create({
    data: {
      actorId: builderId,
      actorRole: 'BUILDER',
      action: 'RESERVATION_CANCELLED',
      entityType: 'BUILDER_RESERVATION',
      entityId: reservationId,
      metadata: cancelled as object,
    },
  });

  await updateProjectUnit(builderId, projectId, meta.unitId, { status: 'AVAILABLE' });
  return { id: reservationId, ...cancelled };
}
