import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import {
  MARKETING_LEAD_ACTION,
  MARKETING_LEAD_ENTITY_TYPE,
} from './marketingLead.service.js';
import { performanceService } from './performance.service.js';

export type MarketingReportType =
  | 'CAMPAIGN_PERFORMANCE'
  | 'LEAD_GENERATION'
  | 'EXPENDITURE'
  | 'CONVERSION_SUMMARY';

export type MarketingReportInterval = 'daily' | 'weekly' | 'monthly';

export interface MarketingReportQuery {
  reportType?: MarketingReportType;
  interval?: MarketingReportInterval;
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

function toIsoWeekKey(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function formatPeriodBucket(isoDate: string, interval: MarketingReportInterval): string {
  if (interval === 'monthly') return isoDate.slice(0, 7);
  if (interval === 'weekly') return toIsoWeekKey(isoDate);
  return isoDate;
}

/**
 * Neutralizes spreadsheet formula triggers (=, +, -, @, tab, CR) and quotes CSV cells safely.
 */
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

function safePercent(num: number, den: number): number {
  if (!Number.isFinite(den) || den <= 0) return 0;
  return Number(((num / den) * 100).toFixed(2));
}

export const marketingReportService = {
  async generateReport(query: MarketingReportQuery = {}) {
    const reportType: MarketingReportType =
      query.reportType ?? 'CAMPAIGN_PERFORMANCE';
    const interval: MarketingReportInterval = query.interval ?? 'daily';
    const startDate = query.startDate
      ? parseDateStrict(query.startDate, 'Start date')
      : undefined;
    const endDate = query.endDate
      ? parseDateStrict(query.endDate, 'End date')
      : undefined;

    if (startDate && endDate && endDate < startDate) {
      throw ApiError.badRequest('End date must be on or after start date');
    }

    const perfReport = await performanceService.getPerformanceReport({
      campaignId: query.campaignId,
      startDate,
      endDate,
      granularity: interval === 'monthly' ? 'monthly' : 'daily',
    });

    const leadWhere: Record<string, unknown> = {
      entityType: MARKETING_LEAD_ENTITY_TYPE,
      action: MARKETING_LEAD_ACTION,
    };
    if (query.campaignId) {
      leadWhere.entityId = query.campaignId;
    }

    const leadLogs = await prisma.auditLog.findMany({
      where: leadWhere,
      select: { metadata: true, createdAt: true },
      orderBy: [{ createdAt: 'asc' }],
    });

    // Aggregate status counts without exposing any personal customer attributes
    const statusByCampaign = new Map<
      string,
      { NEW: number; CONTACTED: number; CONVERTED: number; CLOSED: number }
    >();
    const leadDates: Array<{ status: string; generatedDate: string }> = [];

    for (const row of leadLogs) {
      if (!row.metadata || typeof row.metadata !== 'object' || Array.isArray(row.metadata)) {
        continue;
      }
      const m = row.metadata as Record<string, unknown>;
      const campaignId = typeof m.campaignId === 'string' ? m.campaignId.trim() : '';
      const status = typeof m.status === 'string' ? m.status.trim() : 'NEW';
      const generatedDate =
        typeof m.generatedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.generatedDate)
          ? m.generatedDate
          : row.createdAt.toISOString().slice(0, 10);

      if (!campaignId) continue;
      if (query.campaignId && campaignId !== query.campaignId) continue;
      if (startDate && generatedDate < startDate) continue;
      if (endDate && generatedDate > endDate) continue;

      const bucket = statusByCampaign.get(campaignId) ?? {
        NEW: 0,
        CONTACTED: 0,
        CONVERTED: 0,
        CLOSED: 0,
      };
      if (status === 'NEW' || status === 'CONTACTED' || status === 'CONVERTED' || status === 'CLOSED') {
        bucket[status] += 1;
      }
      statusByCampaign.set(campaignId, bucket);
      leadDates.push({ status, generatedDate });
    }

    const rows: ReportPreviewRow[] = perfReport.campaigns.map((camp) => {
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
      { impressions: number; clicks: number; leadsCount: number; convertedLeads: number; spentInr: number }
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

    for (const row of perfReport.campaigns) {
      const p = formatPeriodBucket(row.startDate, interval);
      const bucket = ensurePeriod(p);
      bucket.impressions += row.impressions;
      bucket.clicks += row.clicks;
      bucket.spentInr += row.spent;
    }

    for (const lead of leadDates) {
      const p = formatPeriodBucket(lead.generatedDate, interval);
      const bucket = ensurePeriod(p);
      bucket.leadsCount += 1;
      if (lead.status === 'CONVERTED') {
        bucket.convertedLeads += 1;
      }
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
      reportType,
      interval,
      filters: {
        campaignId: query.campaignId ?? null,
        startDate: startDate ?? null,
        endDate: endDate ?? null,
      },
      summary: {
        ...perfReport.summary,
        utilizationPercent: safePercent(
          perfReport.summary.totalSpent,
          perfReport.summary.totalBudget,
        ),
      },
      rows,
      periodBreakdown,
      generatedAt: new Date().toISOString(),
    };
  },

  async exportReportCsv(query: MarketingReportQuery = {}) {
    const report = await this.generateReport(query);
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

    const lines = [
      headers.map(sanitizeCsvCell).join(','),
      ...report.rows.map((row) =>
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

    const safeType = report.reportType.toLowerCase();
    const filename = `estatehub-${safeType}-${report.interval}-report.csv`;

    return {
      filename,
      csvContent: lines.join('\n'),
      rowCount: report.rows.length,
    };
  },
};
