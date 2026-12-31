import {
  CampaignChannel,
  CampaignObjective,
  CampaignStatus,
  Prisma,
  type UserRole,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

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

export interface CreateCampaignInput {
  name: string;
  description: string;
  objective: CampaignObjective;
  targetAudience: string;
  targetCity: string;
  channel: CampaignChannel;
  startDate: string;
  endDate: string;
  budget: number;
}

export interface ListCampaignsQuery {
  status?: CampaignStatus;
  search?: string;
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

export const campaignService = {
  async findManagerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async listCampaigns(
    actorId: string,
    actorRole: UserRole,
    query: ListCampaignsQuery = {},
  ) {
    const search = query.search?.trim();
    const where: Prisma.MarketingCampaignWhereInput = {
      ...(actorRole === 'SUPER_ADMIN' ? {} : { managerId: actorId }),
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              { targetAudience: { contains: search, mode: 'insensitive' } },
              { targetCity: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const records = await prisma.marketingCampaign.findMany({
      where,
      include: CAMPAIGN_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    const items = records.map(mapCampaignDto);
    return {
      items,
      count: items.length,
    };
  },

  async createCampaign(
    managerId: string,
    actorRole: UserRole,
    input: CreateCampaignInput,
    requestId?: string,
  ) {
    const startDate = parseIsoDateStrict(input.startDate, 'Start date');
    const endDate = parseIsoDateStrict(input.endDate, 'End date');

    if (endDate.getTime() < startDate.getTime()) {
      throw ApiError.badRequest(
        'Campaign end date must be on or after the start date',
      );
    }

    if (!Number.isFinite(input.budget) || input.budget <= 0) {
      throw ApiError.badRequest('Campaign budget must be a positive INR amount');
    }

    const created = await prisma.$transaction(async (tx) => {
      const record = await tx.marketingCampaign.create({
        data: {
          managerId,
          name: input.name,
          description: input.description,
          objective: input.objective,
          targetAudience: input.targetAudience,
          targetCity: input.targetCity,
          channel: input.channel,
          startDate,
          endDate,
          budget: new Prisma.Decimal(input.budget),
          status: CampaignStatus.DRAFT,
        },
        include: CAMPAIGN_INCLUDE,
      });

      await tx.auditLog.create({
        data: {
          actorId: managerId,
          actorRole,
          action: 'MARKETING_CAMPAIGN_CREATED',
          entityType: 'MARKETING_CAMPAIGN',
          entityId: record.id,
          requestId,
          metadata: {
            name: input.name,
            objective: input.objective,
            targetAudience: input.targetAudience,
            budget: input.budget,
            status: CampaignStatus.DRAFT,
          },
        },
      });

      return record;
    });

    return mapCampaignDto(created);
  },
};
