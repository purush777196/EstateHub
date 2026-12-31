import { AuditLog, CampaignStatus, Prisma, type UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export interface UpdateCampaignBudgetInput {
  budget: number;
  reason?: string;
}

export interface BudgetAdjustmentEntry {
  id: string;
  previousBudget: number;
  newBudget: number;
  reason: string;
  adjustedBy: string;
  adjustedAt: string;
}

type AuditLogWithActor = AuditLog & {
  actor?: {
    email: string;
    profile: { fullName: string | null } | null;
  } | null;
};

function readMetaNumber(
  metadata: Prisma.JsonValue | null | undefined,
  key: string,
): number | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return undefined;
  }
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readMetaString(
  metadata: Prisma.JsonValue | null | undefined,
  key: string,
): string | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return undefined;
  }
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function buildBudgetMetrics(budget: number, spent: number) {
  const remainingBudget = Math.max(0, Number((budget - spent).toFixed(2)));
  const utilizationPercent =
    budget > 0 ? Number(((spent / budget) * 100).toFixed(2)) : 0;

  return {
    allocatedBudget: budget,
    spent,
    remainingBudget,
    utilizationPercent,
    warningThresholdReached: utilizationPercent >= 80,
  };
}

function mapAdjustmentHistory(
  campaign: {
    id: string;
    budget: Prisma.Decimal;
    createdAt: Date;
    manager: { email: string; profile: { fullName: string | null } | null };
  },
  logs: AuditLogWithActor[],
): BudgetAdjustmentEntry[] {
  const managerName =
    campaign.manager.profile?.fullName ?? campaign.manager.email;

  const entries: BudgetAdjustmentEntry[] = [];
  for (const log of logs) {
    if (log.action === 'MARKETING_CAMPAIGN_BUDGET_UPDATED') {
      const previousBudget = readMetaNumber(log.metadata, 'previousBudget') ?? 0;
      const newBudget =
        readMetaNumber(log.metadata, 'newBudget') ?? Number(campaign.budget);
      entries.push({
        id: log.id,
        previousBudget,
        newBudget,
        reason:
          readMetaString(log.metadata, 'reason') ?? 'Campaign budget updated',
        adjustedBy:
          log.actor?.profile?.fullName ?? log.actor?.email ?? managerName,
        adjustedAt: log.createdAt.toISOString(),
      });
    } else if (log.action === 'MARKETING_CAMPAIGN_CREATED') {
      const initialBudget =
        readMetaNumber(log.metadata, 'budget') ?? Number(campaign.budget);
      entries.push({
        id: log.id,
        previousBudget: 0,
        newBudget: initialBudget,
        reason: 'Initial campaign budget allocation',
        adjustedBy:
          log.actor?.profile?.fullName ?? log.actor?.email ?? managerName,
        adjustedAt: log.createdAt.toISOString(),
      });
    }
  }

  return entries;
}

export const campaignBudgetService = {
  async findCampaignManagerId(campaignId: string): Promise<string | null> {
    const campaign = await prisma.marketingCampaign.findUnique({
      where: { id: campaignId },
      select: { managerId: true },
    });
    return campaign?.managerId ?? null;
  },

  async getCampaignBudget(campaignId: string) {
    const campaign = await prisma.marketingCampaign.findUnique({
      where: { id: campaignId },
      include: {
        manager: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
    });

    if (!campaign) {
      throw ApiError.notFound('Marketing campaign not found');
    }

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        entityType: 'MARKETING_CAMPAIGN',
        entityId: campaign.id,
        action: {
          in: [
            'MARKETING_CAMPAIGN_BUDGET_UPDATED',
            'MARKETING_CAMPAIGN_CREATED',
          ],
        },
      },
      include: {
        actor: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const allocated = Number(campaign.budget);
    const spent = Number(campaign.spent);
    const metrics = buildBudgetMetrics(allocated, spent);

    return {
      campaignId: campaign.id,
      campaignName: campaign.name,
      campaignStatus: campaign.status,
      ...metrics,
      adjustmentHistory: mapAdjustmentHistory(campaign, auditLogs),
      updatedAt: campaign.updatedAt.toISOString(),
    };
  },

  async updateCampaignBudget(
    campaignId: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateCampaignBudgetInput,
    requestId?: string,
  ) {
    if (!Number.isFinite(input.budget) || input.budget <= 0) {
      throw ApiError.badRequest(
        'Campaign budget must be a positive INR amount',
      );
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.marketingCampaign.findUnique({
        where: { id: campaignId },
        select: {
          id: true,
          managerId: true,
          status: true,
          budget: true,
          spent: true,
        },
      });

      if (!existing) {
        throw ApiError.notFound('Marketing campaign not found');
      }

      if (existing.managerId !== actorId && actorRole !== 'SUPER_ADMIN') {
        throw ApiError.forbidden(
          'You do not have ownership access to adjust this campaign budget',
        );
      }

      if (
        existing.status === CampaignStatus.COMPLETED ||
        existing.status === CampaignStatus.ARCHIVED
      ) {
        throw ApiError.badRequest(
          `Budget cannot be adjusted for ${existing.status} campaigns`,
        );
      }

      const currentSpent = Number(existing.spent);
      if (input.budget < currentSpent) {
        throw ApiError.badRequest(
          `Budget cannot be lower than existing campaign expenditure (INR ${currentSpent.toLocaleString('en-IN')})`,
        );
      }

      const previousBudget = Number(existing.budget);

      await tx.marketingCampaign.update({
        where: { id: campaignId },
        data: {
          budget: new Prisma.Decimal(input.budget),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'MARKETING_CAMPAIGN_BUDGET_UPDATED',
          entityType: 'MARKETING_CAMPAIGN',
          entityId: campaignId,
          requestId,
          metadata: {
            previousBudget,
            newBudget: input.budget,
            spent: currentSpent,
            reason: input.reason?.trim() || 'Campaign budget allocation updated',
          },
        },
      });
    });

    return this.getCampaignBudget(campaignId);
  },
};
