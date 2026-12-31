import { z } from 'zod';
import { marketingLeadService } from '@/features/marketing/services/marketingLead.service';
import { performanceService } from '@/features/marketing/services/performance.service';
import {
  backendApiClient,
  ENV_CONFIG,
  getAuthToken,
  type ApiResponse,
} from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';

export type MarketingReportType =
  | 'CAMPAIGN_PERFORMANCE'
  | 'LEAD_GENERATION'
  | 'EXPENDITURE'
  | 'CONVERSION_SUMMARY';

export type MarketingReportInterval = 'daily' | 'weekly' | 'monthly';

export const REPORT_TYPE_OPTIONS: Array<{
  value: MarketingReportType;
  label: string;
}> = [
  { value: 'CAMPAIGN_PERFORMANCE', label: 'Campaign Performance Report' },
  { value: 'LEAD_GENERATION', label: 'Lead Generation Report' },
  { value: 'EXPENDITURE', label: 'Advertising Expenditure Report' },
  { value: 'CONVERSION_SUMMARY', label: 'Conversion Rate Summary' },
];

export const REPORT_INTERVAL_OPTIONS: Array<{
  value: MarketingReportInterval;
  label: string;
}> = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

export const reportFilterSchema = z
  .object({
    reportType: z
      .enum([
        'CAMPAIGN_PERFORMANCE',
        'LEAD_GENERATION',
        'EXPENDITURE',
        'CONVERSION_SUMMARY',
      ])
      .default('CAMPAIGN_PERFORMANCE'),
    interval: z.enum(['daily', 'weekly', 'monthly']).default('daily'),
    campaignId: z.string().trim().optional(),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD')
      .optional(),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD')
      .optional(),
  })
  .refine(
    (data) =>
      !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'End date must be on or after start date',
      path: ['endDate'],
    },
  );

export interface MarketingReportFilters {
  reportType: MarketingReportType;
  interval: MarketingReportInterval;
  campaignId?: string;
  startDate?: string;
  endDate?: string;
}

export interface ReportPreviewRow {
  campaignId: string;
  campaignName: string;
  channel: string;
  status: string;
  startDate: string;
  endDate: string;
  impressions: number;
  clicks: number;
  ctrPercent: number;
  leadsCount: number;
  newLeads: number;
  contactedLeads: number;
  convertedLeads: number;
  closedLeads: number;
  conversionRatePercent: number;
  allocatedBudgetInr: number;
  spentInr: number;
  remainingBudgetInr: number;
  utilizationPercent: number;
  costPerLeadInr: number;
}

export interface PeriodBreakdownRow {
  period: string;
  impressions: number;
  clicks: number;
  leadsCount: number;
  convertedLeads: number;
  conversionRatePercent: number;
  spentInr: number;
}

export interface MarketingReportPayload {
  reportType: MarketingReportType;
  interval: MarketingReportInterval;
  filters: {
    campaignId: string | null;
    startDate: string | null;
    endDate: string | null;
  };
  summary: {
    totalCampaigns: number;
    totalBudget: number;
    totalSpent: number;
    remainingBudget: number;
    utilizationPercent: number;
    totalImpressions: number;
    totalClicks: number;
    ctrPercent: number;
    totalLeads: number;
    convertedLeads: number;
    conversionRatePercent: number;
    costPerLead: number;
  };
  rows: ReportPreviewRow[];
  periodBreakdown: PeriodBreakdownRow[];
  generatedAt: string;
}

export function sanitizeCsvCell(raw: unknown): string {
  const str =
    raw === null || raw === undefined
      ? ''
      : String(raw).replace(/\r?\n/g, ' ');
  const trimmedLeading = str.replace(/^[\t\r ]+/, '');
  const hasFormulaTrigger =
    /^[=+\-@\t\r]/.test(str) || /^[=+\-@]/.test(trimmedLeading);
  const safe = hasFormulaTrigger ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildSanitizedReportCsv(rows: ReportPreviewRow[]): string {
  const headers = [
    'Campaign ID',
    'Campaign Name',
    'Channel',
    'Status',
    'Start Date',
    'End Date',
    'Impressions',
    'Clicks',
    'CTR (%)',
    'Total Leads',
    'New Leads',
    'Contacted Leads',
    'Converted Leads',
    'Closed Leads',
    'Conversion Rate (%)',
    'Allocated Budget (INR)',
    'Spent (INR)',
    'Remaining Budget (INR)',
    'Budget Utilization (%)',
    'Cost Per Lead (INR)',
  ];

  const csvLines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) =>
      [
        row.campaignId,
        row.campaignName,
        row.channel,
        row.status,
        row.startDate,
        row.endDate,
        row.impressions,
        row.clicks,
        row.ctrPercent,
        row.leadsCount,
        row.newLeads,
        row.contactedLeads,
        row.convertedLeads,
        row.closedLeads,
        row.conversionRatePercent,
        row.allocatedBudgetInr,
        row.spentInr,
        row.remainingBudgetInr,
        row.utilizationPercent,
        row.costPerLeadInr,
      ]
        .map(sanitizeCsvCell)
        .join(','),
    ),
  ];

  return csvLines.join('\n');
}

function toIsoWeekKey(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function formatPeriodBucket(
  isoDate: string,
  interval: MarketingReportInterval,
): string {
  if (interval === 'monthly') return isoDate.slice(0, 7);
  if (interval === 'weekly') return toIsoWeekKey(isoDate);
  return isoDate;
}

function safePercent(num: number, den: number): number {
  if (!Number.isFinite(den) || den <= 0) return 0;
  return Number(((num / den) * 100).toFixed(2));
}

function buildReportQueryString(filters: Partial<MarketingReportFilters>): string {
  const qs = new URLSearchParams();
  if (filters.reportType) qs.set('reportType', filters.reportType);
  if (filters.interval) qs.set('interval', filters.interval);
  if (filters.campaignId) qs.set('campaignId', filters.campaignId);
  if (filters.startDate) qs.set('startDate', filters.startDate);
  if (filters.endDate) qs.set('endDate', filters.endDate);
  return qs.toString() ? `?${qs.toString()}` : '';
}

function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const marketingReportService = {
  async generateReport(
    rawFilters: Partial<MarketingReportFilters> = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingReportPayload>> {
    const cleaned = {
      reportType: rawFilters.reportType ?? 'CAMPAIGN_PERFORMANCE',
      interval: rawFilters.interval ?? 'daily',
      campaignId: rawFilters.campaignId?.trim() || undefined,
      startDate: rawFilters.startDate?.trim() || undefined,
      endDate: rawFilters.endDate?.trim() || undefined,
    };

    const parsed = reportFilterSchema.safeParse(cleaned);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid report filter criteria',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.get<MarketingReportPayload>(
        `/marketing/reports${buildReportQueryString(parsed.data)}`,
        { bypassMockGuard: true },
      );
    }

    const { reportType, interval, campaignId, startDate, endDate } = parsed.data;
    const perfRes = await performanceService.getPerformanceReport(
      {
        campaignId,
        startDate,
        endDate,
        granularity: interval === 'monthly' ? 'monthly' : 'daily',
      },
      true,
    );

    if (!perfRes.success || !perfRes.data) {
      return {
        success: false,
        statusCode: perfRes.statusCode ?? 400,
        error: perfRes.error ?? 'Failed to compile report metrics',
        source: 'MOCK',
      };
    }

    const leadsRes = await marketingLeadService.listLeads({ campaignId }, true);
    const leads = leadsRes.success && leadsRes.data ? leadsRes.data.items : [];

    const filteredLeads = leads.filter((lead) => {
      if (startDate && lead.generatedDate < startDate) return false;
      if (endDate && lead.generatedDate > endDate) return false;
      return true;
    });

    const statusByCampaign = new Map<
      string,
      { NEW: number; CONTACTED: number; CONVERTED: number; CLOSED: number }
    >();
    for (const lead of filteredLeads) {
      const counts = statusByCampaign.get(lead.campaignId) ?? {
        NEW: 0,
        CONTACTED: 0,
        CONVERTED: 0,
        CLOSED: 0,
      };
      counts[lead.status] += 1;
      statusByCampaign.set(lead.campaignId, counts);
    }

    const rows: ReportPreviewRow[] = perfRes.data.campaigns.map((camp) => {
      const counts = statusByCampaign.get(camp.campaignId) ?? {
        NEW: 0,
        CONTACTED: 0,
        CONVERTED: 0,
        CLOSED: 0,
      };
      return {
        campaignId: camp.campaignId,
        campaignName: camp.name,
        channel: camp.channel,
        status: camp.status,
        startDate: camp.startDate,
        endDate: camp.endDate,
        impressions: camp.impressions,
        clicks: camp.clicks,
        ctrPercent: camp.ctrPercent,
        leadsCount: camp.leadsCount,
        newLeads: counts.NEW,
        contactedLeads: counts.CONTACTED,
        convertedLeads: camp.convertedCount,
        closedLeads: counts.CLOSED,
        conversionRatePercent: camp.conversionRatePercent,
        allocatedBudgetInr: camp.budget,
        spentInr: camp.spent,
        remainingBudgetInr: camp.remainingBudget,
        utilizationPercent: safePercent(camp.spent, camp.budget),
        costPerLeadInr: camp.costPerLead,
      };
    });

    const periodMap = new Map<
      string,
      {
        impressions: number;
        clicks: number;
        leadsCount: number;
        convertedLeads: number;
        spentInr: number;
      }
    >();
    const ensurePeriod = (period: string) => {
      const existing = periodMap.get(period);
      if (existing) return existing;
      const created = {
        impressions: 0,
        clicks: 0,
        leadsCount: 0,
        convertedLeads: 0,
        spentInr: 0,
      };
      periodMap.set(period, created);
      return created;
    };

    const campaigns = usePropertyStore.getState().campaigns;
    const validCampIds = new Set(rows.map((r) => r.campaignId));
    for (const camp of campaigns) {
      if (!validCampIds.has(camp.id)) continue;
      const bucket = ensurePeriod(formatPeriodBucket(camp.startDate, interval));
      bucket.impressions += camp.impressions;
      bucket.clicks += camp.clicks;
      bucket.spentInr += camp.spent;
    }

    for (const lead of filteredLeads) {
      const bucket = ensurePeriod(formatPeriodBucket(lead.generatedDate, interval));
      bucket.leadsCount += 1;
      if (lead.status === 'CONVERTED') bucket.convertedLeads += 1;
    }

    const periodBreakdown: PeriodBreakdownRow[] = [...periodMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, stats]) => ({
        period,
        impressions: stats.impressions,
        clicks: stats.clicks,
        leadsCount: stats.leadsCount,
        convertedLeads: stats.convertedLeads,
        conversionRatePercent: safePercent(stats.convertedLeads, stats.leadsCount),
        spentInr: Number(stats.spentInr.toFixed(2)),
      }));

    return {
      success: true,
      message: 'Marketing report generated',
      data: {
        reportType,
        interval,
        filters: {
          campaignId: campaignId ?? null,
          startDate: startDate ?? null,
          endDate: endDate ?? null,
        },
        summary: {
          ...perfRes.data.summary,
          utilizationPercent: safePercent(
            perfRes.data.summary.totalSpent,
            perfRes.data.summary.totalBudget,
          ),
        },
        rows,
        periodBreakdown,
        generatedAt: new Date().toISOString(),
      },
      source: 'MOCK',
    };
  },

  async exportReportCsv(
    rawFilters: Partial<MarketingReportFilters> = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ filename: string; csvContent: string; rowCount: number }>> {
    const cleaned = {
      reportType: rawFilters.reportType ?? 'CAMPAIGN_PERFORMANCE',
      interval: rawFilters.interval ?? 'daily',
      campaignId: rawFilters.campaignId?.trim() || undefined,
      startDate: rawFilters.startDate?.trim() || undefined,
      endDate: rawFilters.endDate?.trim() || undefined,
    };

    const parsed = reportFilterSchema.safeParse(cleaned);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid export date range or filters',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    const filename = `estatehub-${parsed.data.reportType.toLowerCase()}-${parsed.data.interval}-report.csv`;

    if (!useMock) {
      try {
        const token = getAuthToken();
        const url = `${ENV_CONFIG.apiBaseUrl}/marketing/reports/export${buildReportQueryString(parsed.data)}`;
        const response = await fetch(url, {
          method: 'GET',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (!response.ok) {
          return {
            success: false,
            statusCode: response.status,
            error: `Failed to export CSV (${response.status})`,
            source: 'API',
          };
        }

        const csvContent = await response.text();
        triggerCsvDownload(filename, csvContent);
        const lineCount = Math.max(0, csvContent.trim().split(/\r?\n/).length - 1);
        return {
          success: true,
          message: 'CSV report exported',
          data: { filename, csvContent, rowCount: lineCount },
          source: 'API',
        };
      } catch (err) {
        return {
          success: false,
          statusCode: 500,
          error:
            err instanceof Error ? err.message : 'Unable to export marketing report CSV',
          source: 'API',
        };
      }
    }

    const reportRes = await this.generateReport(parsed.data, true);
    if (!reportRes.success || !reportRes.data) {
      return {
        success: false,
        statusCode: reportRes.statusCode ?? 400,
        error: reportRes.error ?? 'Failed to generate CSV report',
        source: 'MOCK',
      };
    }

    if (reportRes.data.rows.length === 0) {
      return {
        success: false,
        statusCode: 404,
        error: 'No matching report records to export',
        source: 'MOCK',
      };
    }

    const csvContent = buildSanitizedReportCsv(reportRes.data.rows);
    triggerCsvDownload(filename, csvContent);

    return {
      success: true,
      message: 'CSV report exported',
      data: {
        filename,
        csvContent,
        rowCount: reportRes.data.rows.length,
      },
      source: 'MOCK',
    };
  },
};
