import { marketingLeadService } from '@/features/marketing/services/marketingLead.service';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

export type PerformanceGranularity = 'daily' | 'monthly';

export interface PerformanceFilterParams {
  campaignId?: string;
  startDate?: string;
  endDate?: string;
  granularity?: PerformanceGranularity;
}

export interface PerformanceSummary {
  totalCampaigns: number;
  totalBudget: number;
  totalSpent: number;
  remainingBudget: number;
  totalImpressions: number;
  totalClicks: number;
  ctrPercent: number;
  totalLeads: number;
  convertedLeads: number;
  conversionRatePercent: number;
  costPerLead: number;
}

export interface CampaignPerformanceRow {
  campaignId: string;
  name: string;
  channel: string;
  status: string;
  startDate: string;
  endDate: string;
  budget: number;
  spent: number;
  remainingBudget: number;
  impressions: number;
  clicks: number;
  ctrPercent: number;
  leadsCount: number;
  convertedCount: number;
  conversionRatePercent: number;
  costPerLead: number;
}

export interface PerformanceTrendPoint {
  period: string;
  impressions: number;
  clicks: number;
  ctrPercent: number;
  leads: number;
  converted: number;
  conversionRatePercent: number;
  spent: number;
  costPerLead: number;
}

export interface PerformanceReportPayload {
  summary: PerformanceSummary;
  campaigns: CampaignPerformanceRow[];
  trends: PerformanceTrendPoint[];
  granularity: PerformanceGranularity;
}

export function safeRatePercent(numerator: number, denominator: number): number {
  if (!Number.isFinite(denominator) || denominator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(2));
}

export function safeCostPerLead(spent: number, leads: number): number {
  if (!Number.isFinite(leads) || leads <= 0) return 0;
  return Number((spent / leads).toFixed(2));
}

function buildFilterQueryString(params: PerformanceFilterParams): string {
  const qs = new URLSearchParams();
  if (params.campaignId) qs.set('campaignId', params.campaignId);
  if (params.startDate) qs.set('startDate', params.startDate);
  if (params.endDate) qs.set('endDate', params.endDate);
  if (params.granularity) qs.set('granularity', params.granularity);
  return qs.toString() ? `?${qs.toString()}` : '';
}

function buildMockPerformanceReport(
  campaigns: MarketingCampaign[],
  leadEvents: Array<{ campaignId: string; status: string; generatedDate: string }>,
  params: PerformanceFilterParams,
): PerformanceReportPayload {
  const startDate = params.startDate?.trim() || undefined;
  const endDate = params.endDate?.trim() || undefined;
  const hasDateFilter = Boolean(startDate || endDate);

  const filteredCampaigns = campaigns.filter((c) => {
    if (params.campaignId && c.id !== params.campaignId) return false;
    if (startDate && c.endDate < startDate) return false;
    if (endDate && c.startDate > endDate) return false;
    return true;
  });

  const filteredLeads = leadEvents.filter((lead) => {
    if (params.campaignId && lead.campaignId !== params.campaignId) return false;
    if (startDate && lead.generatedDate < startDate) return false;
    if (endDate && lead.generatedDate > endDate) return false;
    return true;
  });

  const leadsByCampaign = new Map<
    string,
    Array<{ campaignId: string; status: string; generatedDate: string }>
  >();
  for (const lead of filteredLeads) {
    const list = leadsByCampaign.get(lead.campaignId) ?? [];
    list.push(lead);
    leadsByCampaign.set(lead.campaignId, list);
  }

  const campaignRows: CampaignPerformanceRow[] = filteredCampaigns.map((camp) => {
    const tracked = leadsByCampaign.get(camp.id) ?? [];
    const leadsCount =
      tracked.length > 0 || hasDateFilter ? tracked.length : camp.leadsGenerated;
    const convertedCount = tracked.filter((l) => l.status === 'CONVERTED').length;

    return {
      campaignId: camp.id,
      name: camp.name,
      channel: camp.channel,
      status: camp.status,
      startDate: camp.startDate,
      endDate: camp.endDate,
      budget: camp.budget,
      spent: camp.spent,
      remainingBudget: Math.max(0, Number((camp.budget - camp.spent).toFixed(2))),
      impressions: camp.impressions,
      clicks: camp.clicks,
      ctrPercent: safeRatePercent(camp.clicks, camp.impressions),
      leadsCount,
      convertedCount,
      conversionRatePercent: safeRatePercent(convertedCount, leadsCount),
      costPerLead: safeCostPerLead(camp.spent, leadsCount),
    };
  });

  const totalBudget = campaignRows.reduce((s, c) => s + c.budget, 0);
  const totalSpent = campaignRows.reduce((s, c) => s + c.spent, 0);
  const totalImpressions = campaignRows.reduce((s, c) => s + c.impressions, 0);
  const totalClicks = campaignRows.reduce((s, c) => s + c.clicks, 0);
  const totalLeads = campaignRows.reduce((s, c) => s + c.leadsCount, 0);
  const convertedLeads = campaignRows.reduce((s, c) => s + c.convertedCount, 0);

  const summary: PerformanceSummary = {
    totalCampaigns: campaignRows.length,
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

  const sortedCampaigns = [...campaignRows].sort((a, b) => {
    if (b.leadsCount !== a.leadsCount) return b.leadsCount - a.leadsCount;
    if (b.conversionRatePercent !== a.conversionRatePercent) {
      return b.conversionRatePercent - a.conversionRatePercent;
    }
    return b.ctrPercent - a.ctrPercent;
  });

  const granularity: PerformanceGranularity =
    params.granularity === 'monthly' ? 'monthly' : 'daily';

  const bucketMap = new Map<
    string,
    { impressions: number; clicks: number; leads: number; converted: number; spent: number }
  >();
  const toPeriod = (iso: string) =>
    granularity === 'monthly' ? iso.slice(0, 7) : iso;
  const ensureBucket = (period: string) => {
    const existing = bucketMap.get(period);
    if (existing) return existing;
    const created = { impressions: 0, clicks: 0, leads: 0, converted: 0, spent: 0 };
    bucketMap.set(period, created);
    return created;
  };

  for (const camp of filteredCampaigns) {
    const bucket = ensureBucket(toPeriod(camp.startDate));
    bucket.impressions += camp.impressions;
    bucket.clicks += camp.clicks;
    bucket.spent += camp.spent;
  }

  for (const lead of filteredLeads) {
    const bucket = ensureBucket(toPeriod(lead.generatedDate));
    bucket.leads += 1;
    if (lead.status === 'CONVERTED') bucket.converted += 1;
  }

  const trends: PerformanceTrendPoint[] = [...bucketMap.entries()]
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

  return {
    summary,
    campaigns: sortedCampaigns,
    trends,
    granularity,
  };
}

export const performanceService = {
  async getPerformanceReport(
    params: PerformanceFilterParams = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PerformanceReportPayload>> {
    if (params.startDate && params.endDate && params.endDate < params.startDate) {
      return {
        success: false,
        statusCode: 400,
        error: 'End date must be on or after start date',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.get<PerformanceReportPayload>(
        `/marketing/performance${buildFilterQueryString(params)}`,
        { bypassMockGuard: true },
      );
    }

    const campaigns = usePropertyStore.getState().campaigns;
    const leadRes = await marketingLeadService.listLeads(
      { campaignId: params.campaignId },
      true,
    );
    const leads = leadRes.success && leadRes.data ? leadRes.data.items : [];

    return {
      success: true,
      message: 'Campaign performance report fetched',
      data: buildMockPerformanceReport(campaigns, leads, params),
      source: 'MOCK',
    };
  },

  async getPerformanceSummary(
    params: PerformanceFilterParams = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PerformanceSummary>> {
    if (!useMock) {
      return backendApiClient.get<PerformanceSummary>(
        `/marketing/performance/summary${buildFilterQueryString(params)}`,
        { bypassMockGuard: true },
      );
    }

    const res = await this.getPerformanceReport(params, true);
    if (!res.success || !res.data) {
      return {
        success: false,
        statusCode: res.statusCode,
        error: res.error ?? 'Failed to fetch performance summary',
        source: 'MOCK',
      };
    }
    return {
      success: true,
      message: 'Campaign performance summary fetched',
      data: res.data.summary,
      source: 'MOCK',
    };
  },

  async getPerformanceTrends(
    params: PerformanceFilterParams = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<
    ApiResponse<{ granularity: PerformanceGranularity; items: PerformanceTrendPoint[] }>
  > {
    if (!useMock) {
      return backendApiClient.get<{
        granularity: PerformanceGranularity;
        items: PerformanceTrendPoint[];
      }>(`/marketing/performance/trends${buildFilterQueryString(params)}`, {
        bypassMockGuard: true,
      });
    }

    const res = await this.getPerformanceReport(params, true);
    if (!res.success || !res.data) {
      return {
        success: false,
        statusCode: res.statusCode,
        error: res.error ?? 'Failed to fetch performance trends',
        source: 'MOCK',
      };
    }
    return {
      success: true,
      message: 'Campaign performance trends fetched',
      data: {
        granularity: res.data.granularity,
        items: res.data.trends,
      },
      source: 'MOCK',
    };
  },
};
