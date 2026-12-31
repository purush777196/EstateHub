import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const dealIdParamSchema = z.object({
  id: z.string().uuid('Invalid deal ID'),
});

export const dealStageEnum = z.enum(['PROPOSED', 'NEGOTIATION', 'ACCEPTED', 'CLOSED']);

export const dealSchema = z.object({
  clientName: z.string().trim().min(2, 'Enter client name').max(150),
  propertyTitle: z.string().trim().min(2, 'Enter property name').max(200),
  proposedPrice: z.number().finite().positive('Enter a valid price').max(9999999999999.99),
  stage: dealStageEnum.default('PROPOSED'),
  note: z.string().trim().max(1000).default(''),
}).strict();

export const dealUpdateSchema = dealSchema.partial().strict();

export type DealInput = z.infer<typeof dealSchema>;
export type DealUpdateInput = z.infer<typeof dealUpdateSchema>;

interface DealMetadata {
  clientName: string;
  propertyTitle: string;
  proposedPrice: number;
  stage: z.infer<typeof dealStageEnum>;
  note: string;
}

export async function listAgentDeals(agentId: string) {
  const logs = await prisma.auditLog.findMany({
    where: { actorId: agentId, entityType: 'AGENT_DEAL' },
    orderBy: { createdAt: 'desc' },
  });

  const latestById = new Map<string, (typeof logs)[number]>();
  for (const log of logs) {
    if (!latestById.has(log.entityId)) {
      latestById.set(log.entityId, log);
    }
  }

  return Array.from(latestById.values()).map(log => {
    const meta = (log.metadata ?? {}) as DealMetadata;
    return { id: log.entityId, ...meta, updatedAt: log.createdAt };
  });
}

async function getLatestDeal(agentId: string, dealId: string) {
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: agentId, entityType: 'AGENT_DEAL', entityId: dealId },
    orderBy: { createdAt: 'desc' },
  });
  if (!latest) {
    throw ApiError.notFound('Deal not found');
  }
  return (latest.metadata ?? {}) as DealMetadata;
}

export async function createAgentDeal(agentId: string, input: DealInput) {
  const id = randomUUID();
  const created = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'DEAL_CREATED',
      entityType: 'AGENT_DEAL',
      entityId: id,
      metadata: input as object,
    },
  });
  return { id, ...input, updatedAt: created.createdAt };
}

export async function updateAgentDeal(agentId: string, dealId: string, input: DealUpdateInput) {
  const existing = await getLatestDeal(agentId, dealId);
  const merged: DealMetadata = { ...existing, ...input };
  const updated = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: `DEAL_${merged.stage}`,
      entityType: 'AGENT_DEAL',
      entityId: dealId,
      metadata: merged as object,
    },
  });
  return { id: dealId, ...merged, updatedAt: updated.createdAt };
}

export async function getAgentDealHistory(agentId: string, dealId: string) {
  await getLatestDeal(agentId, dealId);
  const logs = await prisma.auditLog.findMany({
    where: { actorId: agentId, entityType: 'AGENT_DEAL', entityId: dealId },
    orderBy: { createdAt: 'desc' },
  });

  return logs.map(log => {
    const meta = (log.metadata ?? {}) as DealMetadata;
    return {
      id: log.id,
      action: log.action,
      proposedPrice: meta.proposedPrice,
      stage: meta.stage,
      note: meta.note ?? '',
      createdAt: log.createdAt,
    };
  });
}
