import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const leadIdParamSchema = z.object({
  id: z.string().uuid('Invalid lead ID'),
});

export const leadStageEnum = z.enum([
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'NEGOTIATION',
  'CONVERTED',
]);

export const leadStageSchema = z.object({
  stage: leadStageEnum,
}).strict();

export const leadSchema = z.object({
  name: z.string().trim().min(2, 'Enter lead name').max(150),
  phone: z.string().trim().min(7).max(30),
  email: z.string().trim().email('Enter a valid email').max(255),
  source: z.enum(['WEBSITE', 'REFERRAL', 'WALK_IN', 'SOCIAL_MEDIA', 'PORTAL', 'OTHER']).default('WEBSITE'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  stage: leadStageEnum.default('NEW'),
  notes: z.string().trim().max(1000).default(''),
}).strict();

export const leadUpdateSchema = leadSchema.partial().strict();

export type LeadInput = z.infer<typeof leadSchema>;
export type LeadUpdateInput = z.infer<typeof leadUpdateSchema>;

interface LeadMetadata {
  name: string;
  phone: string;
  email: string;
  source: LeadInput['source'];
  priority: LeadInput['priority'];
  stage?: LeadInput['stage'];
  notes: string;
  deleted?: boolean;
}

export async function listAgentLeads(agentId: string) {
  const logs = await prisma.auditLog.findMany({
    where: { actorId: agentId, entityType: 'AGENT_LEAD' },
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
      const meta = (log.metadata ?? {}) as LeadMetadata;
      return { id: log.entityId, ...meta, stage: meta.stage ?? 'NEW', updatedAt: log.createdAt };
    })
    .filter(lead => !lead.deleted);
}

async function getLatestLead(agentId: string, leadId: string) {
  const latest = await prisma.auditLog.findFirst({
    where: { actorId: agentId, entityType: 'AGENT_LEAD', entityId: leadId },
    orderBy: { createdAt: 'desc' },
  });
  const meta = (latest?.metadata ?? {}) as LeadMetadata;
  if (!latest || meta.deleted) {
    throw ApiError.notFound('Lead not found');
  }
  return meta;
}

export async function createAgentLead(agentId: string, input: LeadInput) {
  const id = randomUUID();
  const created = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'LEAD_CREATED',
      entityType: 'AGENT_LEAD',
      entityId: id,
      metadata: { ...input, deleted: false } as object,
    },
  });
  return { id, ...input, updatedAt: created.createdAt };
}

export async function updateAgentLead(agentId: string, leadId: string, input: LeadUpdateInput) {
  const existing = await getLatestLead(agentId, leadId);
  const merged: LeadMetadata = { ...existing, ...input, deleted: false };
  const updated = await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'LEAD_UPDATED',
      entityType: 'AGENT_LEAD',
      entityId: leadId,
      metadata: merged as object,
    },
  });
  return { id: leadId, ...merged, updatedAt: updated.createdAt };
}

export async function deleteAgentLead(agentId: string, leadId: string) {
  const existing = await getLatestLead(agentId, leadId);
  await prisma.auditLog.create({
    data: {
      actorId: agentId,
      actorRole: 'AGENT',
      action: 'LEAD_DELETED',
      entityType: 'AGENT_LEAD',
      entityId: leadId,
      metadata: { ...existing, deleted: true } as object,
    },
  });
  return { id: leadId, deleted: true };
}
