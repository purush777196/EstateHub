import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const clientIdParamSchema = z.object({
  id: z.string().uuid('Invalid client ID'),
});

export const clientQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
}).strict();

export const clientSchema = z.object({
  name: z.string().trim().min(2, 'Enter client name').max(150),
  phone: z.string().trim().min(7).max(30),
  email: z.string().trim().email('Enter a valid email').max(255),
  notes: z.string().trim().max(1000).default(''),
}).strict();

export const clientUpdateSchema = clientSchema.partial().strict();

export type ClientInput = z.infer<typeof clientSchema>;
export type ClientUpdateInput = z.infer<typeof clientUpdateSchema>;

interface ClientMetadata {
  name: string;
  phone: string;
  email: string;
  notes: string;
  deleted?: boolean;
}

export async function listAgentClients(agentId: string, search?: string) {
  const logs = await prisma.auditLog.findMany({
    where: { actorId: agentId, entityType: 'AGENT_CLIENT' },
    orderBy: { createdAt: 'desc' },
  });

  const latestById = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!latestById.has(log.entityId)) {
      latestById.set(log.entityId, log);
    }
  }

  const term = search?.trim().toLowerCase();
  return Array.from(latestById.values())
    .map(log => {
      const meta = (log.metadata ?? {}) as ClientMetadata;
      return { id: log.entityId, ...meta, updatedAt: log.createdAt };
    })
    .filter(client => !client.deleted)
    .filter(client =>
      !term
        ? true
        : client.name.toLowerCase().includes(term) ||
          client.phone.toLowerCase().includes(term) ||
          client.email.toLowerCase().includes(term),
    );
}

async function getLatestClient(agentId: string, clientId: string) {
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: agentId, entityType: 'AGENT_CLIENT', entityId: clientId },
    orderBy: { createdAt: 'desc' },
  });
  const meta = (latest?.metadata ?? {}) as ClientMetadata;
  if (!latest || meta.deleted) {
    throw ApiError.notFound('Client not found');
  }
  return meta;
}

export async function createAgentClient(agentId: string, input: ClientInput) {
  const id = randomUUID();
  const created = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'CLIENT_CREATED',
      entityType: 'AGENT_CLIENT',
      entityId: id,
      metadata: { ...input, deleted: false } as object,
    },
  });
  return { id, ...input, updatedAt: created.createdAt };
}

export async function updateAgentClient(agentId: string, clientId: string, input: ClientUpdateInput) {
  const existing = await getLatestClient(agentId, clientId);
  const merged: ClientMetadata = { ...existing, ...input, deleted: false };
  const updated = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'CLIENT_UPDATED',
      entityType: 'AGENT_CLIENT',
      entityId: clientId,
      metadata: merged as object,
    },
  });
  return { id: clientId, ...merged, updatedAt: updated.createdAt };
}

export async function deleteAgentClient(agentId: string, clientId: string) {
  const existing = await getLatestClient(agentId, clientId);
  await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'CLIENT_DELETED',
      entityType: 'AGENT_CLIENT',
      entityId: clientId,
      metadata: { ...existing, deleted: true } as object,
    },
  });
  return { id: clientId, deleted: true };
}
