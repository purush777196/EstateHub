import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const appointmentIdParamSchema = z.object({
  id: z.string().uuid('Invalid appointment ID'),
});

export const appointmentSchema = z.object({
  clientName: z.string().trim().min(2, 'Enter client name').max(150),
  propertyTitle: z.string().trim().min(2, 'Enter property name').max(200),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  time: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format'),
  notes: z.string().trim().max(1000).default(''),
}).strict();

export const appointmentUpdateSchema = appointmentSchema.partial().strict();

export type AppointmentInput = z.infer<typeof appointmentSchema>;
export type AppointmentUpdateInput = z.infer<typeof appointmentUpdateSchema>;

interface AppointmentMetadata extends AppointmentInput {
  status: 'SCHEDULED' | 'CANCELLED';
}

export async function listAgentAppointments(agentId: string) {
  const logs = await prisma.auditLog.findMany({
    where: { actorId: agentId, entityType: 'AGENT_APPOINTMENT' },
    orderBy: { createdAt: 'desc' },
  });

  const latestById = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!latestById.has(log.entityId)) {
      latestById.set(log.entityId, log);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const all = Array.from(latestById.values()).map(log => {
    const meta = (log.metadata ?? {}) as AppointmentMetadata;
    return { id: log.entityId, ...meta, updatedAt: log.createdAt };
  });

  const upcoming = all
    .filter(a => a.status === 'SCHEDULED' && a.date >= today)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const past = all
    .filter(a => a.status === 'CANCELLED' || a.date < today)
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  return { upcoming, past, all };
}

async function getLatestAppointment(agentId: string, appointmentId: string) {
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: agentId, entityType: 'AGENT_APPOINTMENT', entityId: appointmentId },
    orderBy: { createdAt: 'desc' },
  });
  if (!latest) {
    throw ApiError.notFound('Appointment not found');
  }
  return (latest.metadata ?? {}) as AppointmentMetadata;
}

async function ensureNoConflict(agentId: string, date: string, time: string, excludeId?: string) {
  const { upcoming } = await listAgentAppointments(agentId);
  const conflict = upcoming.find(a => a.id !== excludeId && a.date === date && a.time === time);
  if (conflict) {
    throw ApiError.conflict(`Time slot ${date} ${time} conflicts with an existing appointment`);
  }
}

export async function createAgentAppointment(agentId: string, input: AppointmentInput) {
  await ensureNoConflict(agentId, input.date, input.time);
  const id = randomUUID();
  const metadata: AppointmentMetadata = { ...input, status: 'SCHEDULED' };
  const created = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'APPOINTMENT_SCHEDULED',
      entityType: 'AGENT_APPOINTMENT',
      entityId: id,
      metadata: metadata as object,
    },
  });
  return { id, ...metadata, updatedAt: created.createdAt };
}

export async function updateAgentAppointment(
  agentId: string,
  appointmentId: string,
  input: AppointmentUpdateInput,
) {
  const existing = await getLatestAppointment(agentId, appointmentId);
  if (existing.status === 'CANCELLED') {
    throw ApiError.conflict('Cannot edit a cancelled appointment');
  }

  const nextDate = input.date ?? existing.date;
  const nextTime = input.time ?? existing.time;
  await ensureNoConflict(agentId, nextDate, nextTime, appointmentId);

  const merged: AppointmentMetadata = { ...existing, ...input, status: 'SCHEDULED' };
  const updated = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'APPOINTMENT_UPDATED',
      entityType: 'AGENT_APPOINTMENT',
      entityId: appointmentId,
      metadata: merged as object,
    },
  });
  return { id: appointmentId, ...merged, updatedAt: updated.createdAt };
}

export async function cancelAgentAppointment(agentId: string, appointmentId: string) {
  const existing = await getLatestAppointment(agentId, appointmentId);
  if (existing.status === 'CANCELLED') {
    throw ApiError.conflict('Appointment is already cancelled');
  }

  const cancelled: AppointmentMetadata = { ...existing, status: 'CANCELLED' };
  const updated = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'APPOINTMENT_CANCELLED',
      entityType: 'AGENT_APPOINTMENT',
      entityId: appointmentId,
      metadata: cancelled as object,
    },
  });
  return { id: appointmentId, ...cancelled, updatedAt: updated.createdAt };
}
