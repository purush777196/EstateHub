import {
  CampaignChannel,
  CampaignObjective,
  CampaignStatus,
  Prisma,
  type UserRole,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const VALID_CAMPAIGN_TRANSITIONS: Record<
  CampaignStatus,
  CampaignStatus[]
> = {
  DRAFT: [CampaignStatus.ACTIVE, CampaignStatus.ARCHIVED],
  ACTIVE: [
    CampaignStatus.PAUSED,
    CampaignStatus.COMPLETED,
    CampaignStatus.ARCHIVED,
  ],
  PAUSED: [
    CampaignStatus.ACTIVE,
    CampaignStatus.COMPLETED,
    CampaignStatus.ARCHIVED,
  ],
  COMPLETED: [CampaignStatus.ARCHIVED],
  ARCHIVED: [],
};

export function canTransitionCampaignStatus(
  from: CampaignStatus,
  to: CampaignStatus,
): boolean {
  return VALID_CAMPAIGN_TRANSITIONS[from]?.includes(to) ?? false;
}

const CAMPAIGN_INCLUDE = {
  manager: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
} satisfies Prisma.MarketingCampaignInclude;

type CampaignWithManager = Prisma.MarketingCampaignGetPayload<{
  include: typeof CAMPAIGN_INCLUDE;
}>;

export interface UpdateCampaignDetailsInput {
  name?: string;
  description?: string;
  objective?: CampaignObjective;
  targetAudience?: string;
  targetCity?: string;
  channel?: CampaignChannel;
  startDate?: string;
  endDate?: string;
  budget?: number;
}

function parseIsoDateStrict(dateStr: string, label: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw ApiError.badRequest(`${label} must be in YYYY-MM-DD format`);
  }
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dateStr
  ) {
    throw ApiError.badRequest(`${label} is not a valid calendar date`);
  }
  return parsed;
}

function mapCampaignDto(item: CampaignWithManager) {
  return {
    id: item.id,
    managerId: item.managerId,
    managerName: item.manager.profile?.fullName ?? item.manager.email,
    name: item.name,
    description: item.description,
    objective: item.objective,
    targetAudience: item.targetAudience,
    targetCity: item.targetCity,
    channel: item.channel,
    startDate: item.startDate.toISOString().slice(0, 10),
    endDate: item.endDate.toISOString().slice(0, 10),
    budget: Number(item.budget),
    spent: Number(item.spent),
    impressions: item.impressions,
    clicks: item.clicks,
    leadsGenerated: item.leadsGenerated,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export const campaignLifecycleService = {
  async findCampaignManagerId(campaignId: string): Promise<string | null> {
    const campaign = await prisma.marketingCampaign.findUnique({
      where: { id: campaignId },
      select: { managerId: true },
    });
    return campaign?.managerId ?? null;
  },

  async updateCampaignDetails(
    campaignId: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateCampaignDetailsInput,
    requestId?: string,
  ) {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.marketingCampaign.findUnique({
        where: { id: campaignId },
        select: {
          id: true,
          managerId: true,
          status: true,
          startDate: true,
          endDate: true,
        },
      });

      if (!existing) {
        throw ApiError.notFound('Marketing campaign not found');
      }

      if (existing.managerId !== actorId && actorRole !== 'SUPER_ADMIN') {
        throw ApiError.forbidden(
          'You do not have ownership access to modify this campaign',
        );
      }

      if (
        existing.status === CampaignStatus.COMPLETED ||
        existing.status === CampaignStatus.ARCHIVED
      ) {
        throw ApiError.badRequest(
          `Campaigns with status ${existing.status} cannot be edited`,
        );
      }

      const nextStartDate = input.startDate
        ? parseIsoDateStrict(input.startDate, 'Start date')
        : existing.startDate;
      const nextEndDate = input.endDate
        ? parseIsoDateStrict(input.endDate, 'End date')
        : existing.endDate;

      if (nextEndDate.getTime() < nextStartDate.getTime()) {
        throw ApiError.badRequest(
          'Campaign end date must be on or after the start date',
        );
      }

      if (
        input.budget !== undefined &&
        (!Number.isFinite(input.budget) || input.budget <= 0)
      ) {
        throw ApiError.badRequest('Campaign budget must be a positive INR amount');
      }

      const record = await tx.marketingCampaign.update({
        where: { id: campaignId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.objective !== undefined ? { objective: input.objective } : {}),
          ...(input.targetAudience !== undefined
            ? { targetAudience: input.targetAudience }
            : {}),
          ...(input.targetCity !== undefined
            ? { targetCity: input.targetCity }
            : {}),
          ...(input.channel !== undefined ? { channel: input.channel } : {}),
          ...(input.startDate !== undefined ? { startDate: nextStartDate } : {}),
          ...(input.endDate !== undefined ? { endDate: nextEndDate } : {}),
          ...(input.budget !== undefined
            ? { budget: new Prisma.Decimal(input.budget) }
            : {}),
        },
        include: CAMPAIGN_INCLUDE,
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'MARKETING_CAMPAIGN_UPDATED',
          entityType: 'MARKETING_CAMPAIGN',
          entityId: campaignId,
          requestId,
          metadata: {
            updatedFields: Object.keys(input),
          },
        },
      });

      return record;
    });

    return mapCampaignDto(updated);
  },

  async transitionCampaignStatus(
    campaignId: string,
    actorId: string,
    actorRole: UserRole,
    nextStatus: CampaignStatus,
    requestId?: string,
  ) {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.marketingCampaign.findUnique({
        where: { id: campaignId },
        select: {
          id: true,
          managerId: true,
          status: true,
        },
      });

      if (!existing) {
        throw ApiError.notFound('Marketing campaign not found');
      }

      if (existing.managerId !== actorId && actorRole !== 'SUPER_ADMIN') {
        throw ApiError.forbidden(
          'You do not have ownership access to update this campaign status',
        );
      }

      if (!canTransitionCampaignStatus(existing.status, nextStatus)) {
        throw ApiError.badRequest(
          `Invalid campaign status transition from ${existing.status} to ${nextStatus}`,
        );
      }

      const result = await tx.marketingCampaign.updateMany({
        where: {
          id: campaignId,
          status: existing.status,
        },
        data: {
          status: nextStatus,
        },
      });

      if (result.count === 0) {
        throw ApiError.conflict(
          'Campaign status changed concurrently and could not be updated',
        );
      }

      const refreshed = await tx.marketingCampaign.findUniqueOrThrow({
        where: { id: campaignId },
        include: CAMPAIGN_INCLUDE,
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'MARKETING_CAMPAIGN_STATUS_UPDATED',
          entityType: 'MARKETING_CAMPAIGN',
          entityId: campaignId,
          requestId,
          metadata: {
            previousStatus: existing.status,
            nextStatus,
          },
        },
      });

      return refreshed;
    });

    return mapCampaignDto(updated);
  },
};
