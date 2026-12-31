import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const reminderIdParamSchema = z.object({
  id: z.string().uuid('Invalid reminder ID'),
});

export const reminderSchema = z.object({
  clientName: z.string().trim().min(2, 'Enter client name').max(150),
  title: z.string().trim().min(2, 'Enter reminder title').max(200),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  time: z.string().trim().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format'),
  notes: z.string().trim().max(1000).default(''),
}).strict();

export const reminderUpdateSchema = reminderSchema.partial().strict();

export type ReminderInput = z.infer<typeof reminderSchema>;
export type ReminderUpdateInput = z.infer<typeof reminderUpdateSchema>;

interface ReminderMetadata extends ReminderInput {
  completed: boolean;
  deleted?: boolean;
}

export async function listAgentReminders(agentId: string) {
  const logs = await prisma.auditLog.findMany({
    where: { actorId: agentId, entityType: 'AGENT_REMINDER' },
    orderBy: { createdAt: 'desc' },
  });

  const latestById = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!latestById.has(log.entityId)) {
      latestById.set(log.entityId, log);
    }
  }

  const nowKey = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const active = Array.from(latestById.values())
    .map(log => {
      const meta = (log.metadata ?? {}) as ReminderMetadata;
      const isOverdue = !meta.completed && `${meta.date} ${meta.time}` < nowKey;
      return { id: log.entityId, ...meta, isOverdue, updatedAt: log.createdAt };
    })
    .filter(r => !r.deleted);

  const overdue = active.filter(r => !r.completed && r.isOverdue);
  const upcoming = active.filter(r => !r.completed && !r.isOverdue);
  const completed = active.filter(r => r.completed);

  return { overdue, upcoming, completed, all: active };
}

async function getLatestReminder(agentId: string, reminderId: string) {
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: agentId, entityType: 'AGENT_REMINDER', entityId: reminderId },
    orderBy: { createdAt: 'desc' },
  });
  const meta = (latest?.metadata ?? {}) as ReminderMetadata;
  if (!latest || meta.deleted) {
    throw ApiError.notFound('Reminder not found');
  }
  return meta;
}

export async function createAgentReminder(agentId: string, input: ReminderInput) {
  const id = randomUUID();
  const metadata: ReminderMetadata = { ...input, completed: false, deleted: false };
  const created = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'REMINDER_CREATED',
      entityType: 'AGENT_REMINDER',
      entityId: id,
      metadata: metadata as object,
    },
  });
  return { id, ...metadata, updatedAt: created.createdAt };
}

export async function updateAgentReminder(
  agentId: string,
  reminderId: string,
  input: ReminderUpdateInput,
) {
  const existing = await getLatestReminder(agentId, reminderId);
  const merged: ReminderMetadata = { ...existing, ...input, deleted: false };
  const updated = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'REMINDER_UPDATED',
      entityType: 'AGENT_REMINDER',
      entityId: reminderId,
      metadata: merged as object,
    },
  });
  return { id: reminderId, ...merged, updatedAt: updated.createdAt };
}

export async function completeAgentReminder(agentId: string, reminderId: string) {
  const existing = await getLatestReminder(agentId, reminderId);
  const merged: ReminderMetadata = { ...existing, completed: true, deleted: false };
  const updated = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'REMINDER_COMPLETED',
      entityType: 'AGENT_REMINDER',
      entityId: reminderId,
      metadata: merged as object,
    },
  });
  return { id: reminderId, ...merged, updatedAt: updated.createdAt };
}

export async function deleteAgentReminder(agentId: string, reminderId: string) {
  const existing = await getLatestReminder(agentId, reminderId);
  await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'REMINDER_DELETED',
      entityType: 'AGENT_REMINDER',
      entityId: reminderId,
      metadata: { ...existing, deleted: true } as object,
    },
  });
  return { id: reminderId, deleted: true };
}
