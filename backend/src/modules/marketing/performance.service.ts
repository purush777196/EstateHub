import { AuditLog, CampaignChannel, CampaignStatus } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import {
  MARKETING_LEAD_ACTION,
  MARKETING_LEAD_ENTITY_TYPE,
} from './marketingLead.service.js';

export type PerformanceGranularity = 'daily' | 'monthly';

export interface PerformanceFilterQuery {
  campaignId?: string;
  startDate?: string;
  endDate?: string;
  granularity?: PerformanceGranularity;
}

interface ParsedLeadEvent {
  campaignId: string;
  status: string;
  generatedDate: string;
}

function parseDateStrict(dateStr: string, label: string): string {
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
  return dateStr;
}

function safeRatePercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(denominator) || denominator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(2));
}

function safeCostPerLead(spent: number, leads: number): number {
  if (!Number.isFinite(leads) || leads <= 0) return 0;
  return Number((spent / leads).toFixed(2));
}

function parseLeadEvent(log: Pick<AuditLog, 'metadata' | 'createdAt'>): ParsedLeadEvent | null {
  if (!log.metadata || typeof log.metadata !== 'object' || Array.isArray(log.metadata)) {
    return null;
  }
  const m = log.metadata as Record<string, unknown>;
  const campaignId = typeof m.campaignId === 'string' ? m.campaignId.trim() : '';
  const status = typeof m.status === 'string' ? m.status.trim() : 'NEW';
  const generatedDate =
    typeof m.generatedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.generatedDate)
      ? m.generatedDate
      : log.createdAt.toISOString().slice(0, 10);

  if (!campaignId) return null;
  return { campaignId, status, generatedDate };
}

function formatDateIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

interface RawCampaignRow {
  id: string;
  name: string;
  channel: CampaignChannel;
  status: CampaignStatus;
  startDate: Date;
  endDate: Date;
  budget: unknown;
  spent: unknown;
  impressions: number;
  clicks: number;
  leadsGenerated: number;
}

async function fetchPerformanceData(query: PerformanceFilterQuery) {
  const startDate = query.startDate
    ? parseDateStrict(query.startDate, 'Start date')
    : undefined;
  const endDate = query.endDate
    ? parseDateStrict(query.endDate, 'End date')
    : undefined;

  if (startDate && endDate && endDate < startDate) {
    throw ApiError.badRequest('End date must be on or after start date');
  }

  const campaignWhere: Record<string, unknown> = {};
  if (query.campaignId) {
    campaignWhere.id = query.campaignId;
  }
  if (startDate) {
    campaignWhere.endDate = { gte: new Date(`${startDate}T00:00:00.000Z`) };
  }
  if (endDate) {
    campaignWhere.startDate = { lte: new Date(`${endDate}T00:00:00.000Z`) };
  }

  const leadLogWhere: Record<string, unknown> = {
    entityType: MARKETING_LEAD_ENTITY_TYPE,
    action: MARKETING_LEAD_ACTION,
  };
  if (query.campaignId) {
    leadLogWhere.entityId = query.campaignId;
  }

  const [campaigns, leadLogs] = await Promise.all([
    prisma.marketingCampaign.findMany({
      where: campaignWhere,
      orderBy: [{ createdAt: 'desc' }],
    }),
    prisma.auditLog.findMany({
      where: leadLogWhere,
      select: { metadata: true, createdAt: true },
      orderBy: [{ createdAt: 'asc' }],
    }),
  ]);

  const hasDateFilter = Boolean(startDate || endDate);

  const parsedLeads = (leadLogs as Array<Pick<AuditLog, 'metadata' | 'createdAt'>>)
    .map(parseLeadEvent)
    .filter((item): item is ParsedLeadEvent => item !== null)
    .filter((item) => {
      if (query.campaignId && item.campaignId !== query.campaignId) return false;
      if (startDate && item.generatedDate < startDate) return false;
      if (endDate && item.generatedDate > endDate) return false;
      return true;
    });

  return {
    campaigns: campaigns as unknown as RawCampaignRow[],
    parsedLeads,
    hasDateFilter,
  };
}

export const performanceService = {
  async getPerformanceReport(query: PerformanceFilterQuery = {}) {
    const { campaigns, parsedLeads, hasDateFilter } =
      await fetchPerformanceData(query);

    const leadsByCampaign = new Map<string, ParsedLeadEvent[]>();
    for (const lead of parsedLeads) {
      const bucket = leadsByCampaign.get(lead.campaignId) ?? [];
      bucket.push(lead);
      leadsByCampaign.set(lead.campaignId, bucket);
    }

    const campaignMetrics = campaigns.map((campaign) => {
      const tracked = leadsByCampaign.get(campaign.id) ?? [];
      const leadsCount =
        tracked.length > 0 || hasDateFilter
          ? tracked.length
          : campaign.leadsGenerated;
      const convertedCount = tracked.filter((l) => l.status === 'CONVERTED').length;

      const budget = Number(campaign.budget) || 0;
      const spent = Number(campaign.spent) || 0;
      const impressions = campaign.impressions || 0;
      const clicks = campaign.clicks || 0;

      return {
        campaignId: campaign.id,
        name: campaign.name,
        channel: campaign.channel,
        status: campaign.status,
        startDate: formatDateIso(campaign.startDate),
        endDate: formatDateIso(campaign.endDate),
        budget,
        spent,
        remainingBudget: Math.max(0, Number((budget - spent).toFixed(2))),
        impressions,
        clicks,
        ctrPercent: safeRatePercent(clicks, impressions),
        leadsCount,
        convertedCount,
        conversionRatePercent: safeRatePercent(convertedCount, leadsCount),
        costPerLead: safeCostPerLead(spent, leadsCount),
      };
    });

    const totalBudget = campaignMetrics.reduce((s, c) => s + c.budget, 0);
    const totalSpent = campaignMetrics.reduce((s, c) => s + c.spent, 0);
    const totalImpressions = campaignMetrics.reduce((s, c) => s + c.impressions, 0);
    const totalClicks = campaignMetrics.reduce((s, c) => s + c.clicks, 0);
    const totalLeads = campaignMetrics.reduce((s, c) => s + c.leadsCount, 0);
    const convertedLeads = campaignMetrics.reduce((s, c) => s + c.convertedCount, 0);

    const summary = {
      totalCampaigns: campaignMetrics.length,
      totalBudget: Number(totalBudget.toFixed(2)),
      totalSpent: Number(totalSpent.toFixed(2)),
      remainingBudget: Math.max(0, Number((totalBudget - totalSpent).toFixed(2))),
      totalImpressions,
      totalClicks,
      ctrPercent: safeRatePercent(totalClicks, totalImpressions),
      totalLeads,
      convertedLeads,
      conversionRatePercent: safeRatePercent(convertedLeads, totalLeads),
      costPerLead: safeCostPerLead(totalSpent, totalLeads),
    };

    const topPerformingCampaigns = [...campaignMetrics].sort((a, b) => {
      if (b.leadsCount !== a.leadsCount) return b.leadsCount - a.leadsCount;
      if (b.conversionRatePercent !== a.conversionRatePercent) {
        return b.conversionRatePercent - a.conversionRatePercent;
      }
      if (b.ctrPercent !== a.ctrPercent) return b.ctrPercent - a.ctrPercent;
      return b.clicks - a.clicks;
    });

    const granularity: PerformanceGranularity =
      query.granularity === 'monthly' ? 'monthly' : 'daily';

    const trends = buildTrendsSeries(
      campaigns,
      parsedLeads,
      granularity,
    );

    return {
      summary,
      campaigns: topPerformingCampaigns,
      trends,
      granularity,
    };
  },

  async getPerformanceSummary(query: PerformanceFilterQuery = {}) {
    const report = await this.getPerformanceReport(query);
    return report.summary;
  },

  async getPerformanceTrends(query: PerformanceFilterQuery = {}) {
    const report = await this.getPerformanceReport(query);
    return {
      granularity: report.granularity,
      items: report.trends,
    };
  },
};

function buildTrendsSeries(
  campaigns: RawCampaignRow[],
  parsedLeads: ParsedLeadEvent[],
  granularity: PerformanceGranularity,
) {
  const bucketMap = new Map<
    string,
    { impressions: number; clicks: number; leads: number; converted: number; spent: number }
  >();

  const toPeriod = (isoDate: string) =>
    granularity === 'monthly' ? isoDate.slice(0, 7) : isoDate;

  const ensureBucket = (period: string) => {
    const existing = bucketMap.get(period);
    if (existing) return existing;
    const created = { impressions: 0, clicks: 0, leads: 0, converted: 0, spent: 0 };
    bucketMap.set(period, created);
    return created;
  };

  for (const campaign of campaigns) {
    const period = toPeriod(formatDateIso(campaign.startDate));
    const bucket = ensureBucket(period);
    bucket.impressions += campaign.impressions || 0;
    bucket.clicks += campaign.clicks || 0;
    bucket.spent += Number(campaign.spent) || 0;
  }

  for (const lead of parsedLeads) {
    const period = toPeriod(lead.generatedDate);
    const bucket = ensureBucket(period);
    bucket.leads += 1;
    if (lead.status === 'CONVERTED') {
      bucket.converted += 1;
    }
  }

  return [...bucketMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, stats]) => ({
      period,
      impressions: stats.impressions,
      clicks: stats.clicks,
      ctrPercent: safeRatePercent(stats.clicks, stats.impressions),
      leads: stats.leads,
      converted: stats.converted,
      conversionRatePercent: safeRatePercent(stats.converted, stats.leads),
      spent: Number(stats.spent.toFixed(2)),
      costPerLead: safeCostPerLead(stats.spent, stats.leads),
    }));
}
