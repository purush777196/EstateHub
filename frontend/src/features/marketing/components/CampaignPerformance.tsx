import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import { CampaignTrendChart } from '@/features/marketing/components/CampaignTrendChart';
import { PerformanceMetrics } from '@/features/marketing/components/PerformanceMetrics';
import {
  performanceService,
  type PerformanceGranularity,
  type PerformanceReportPayload,
} from '@/features/marketing/services/performance.service';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

const EMPTY_REPORT: PerformanceReportPayload = {
  summary: {
    totalCampaigns: 0,
    totalBudget: 0,
    totalSpent: 0,
    remainingBudget: 0,
    totalImpressions: 0,
    totalClicks: 0,
    ctrPercent: 0,
    totalLeads: 0,
    convertedLeads: 0,
    conversionRatePercent: 0,
    costPerLead: 0,
  },
  campaigns: [],
  trends: [],
  granularity: 'daily',
};

export const CampaignPerformance: React.FC = () => {
  const { campaigns } = usePropertyStore();
  const [report, setReport] = useState<PerformanceReportPayload>(EMPTY_REPORT);
  const [loading, setLoading] = useState(true);
  const [campaignFilter, setCampaignFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [granularity, setGranularity] = useState<PerformanceGranularity>('daily');

  const loadPerformance = useCallback(async () => {
    setLoading(true);
    const res = await performanceService.getPerformanceReport({
      campaignId: campaignFilter !== 'ALL' ? campaignFilter : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      granularity,
    });

    if (res.success && res.data) {
      setReport(res.data);
    } else if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Unable to load campaign performance');
    }
    setLoading(false);
  }, [campaignFilter, startDate, endDate, granularity]);

  useEffect(() => {
    void loadPerformance();
  }, [loadPerformance]);

  const hasActiveFilters =
    campaignFilter !== 'ALL' || Boolean(startDate) || Boolean(endDate);

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Campaign Performance Analytics
            </h3>
            <p className="text-xs text-slate-500">
              Analyze impressions, clicks, CTR, lead conversion, expenditure, and cost per lead (INR).
            </p>
          </div>
          <Badge variant="gold">
            <BarChart3 className="mr-1 h-3 w-3" />
            {report.summary.totalCampaigns} Campaign
            {report.summary.totalCampaigns === 1 ? '' : 's'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Campaign</span>
            <Select
              aria-label="Performance campaign filter"
              value={campaignFilter}
              onChange={(e) => setCampaignFilter(e.target.value)}
              className="w-56"
            >
              <option value="ALL">All Campaigns</option>
              {campaigns.map((camp) => (
                <option key={camp.id} value={camp.id}>
                  {camp.name}
                </option>
              ))}
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>From Date</span>
            <Input
              aria-label="Performance start date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-40"
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>To Date</span>
            <Input
              aria-label="Performance end date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-40"
            />
          </label>

          {hasActiveFilters && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setCampaignFilter('ALL');
                setStartDate('');
                setEndDate('');
              }}
              aria-label="Reset performance filters"
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset Filters
            </Button>
          )}
        </div>
      </Card>

      <PerformanceMetrics summary={report.summary} />

      <CampaignTrendChart
        trends={report.trends}
        campaigns={report.campaigns}
        granularity={granularity}
        onGranularityChange={setGranularity}
      />

      <Card className="overflow-hidden p-4">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Top-Performing Campaigns
          </h4>
          <span className="text-xs text-slate-500">
            Ranked by leads generated, conversion %, and CTR
          </span>
        </div>

        {loading ? (
          <p className="py-4 text-center text-xs text-slate-500">
            Loading campaign performance metrics...
          </p>
        ) : report.campaigns.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            No campaigns match the selected campaign or date range filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className="w-full text-left text-xs"
              aria-label="Top performing campaigns"
            >
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3 font-semibold">Campaign</th>
                  <th className="py-2 px-3 font-semibold">Status</th>
                  <th className="py-2 px-3 font-semibold">Impressions</th>
                  <th className="py-2 px-3 font-semibold">Clicks</th>
                  <th className="py-2 px-3 font-semibold">CTR</th>
                  <th className="py-2 px-3 font-semibold">Leads</th>
                  <th className="py-2 px-3 font-semibold">Conversion</th>
                  <th className="py-2 px-3 font-semibold">Expenditure</th>
                  <th className="py-2 pl-3 font-semibold">CPL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {report.campaigns.map((row) => (
                  <tr
                    key={row.campaignId}
                    data-testid={`performance-row-${row.campaignId}`}
                  >
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {row.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {row.channel.replace(/_/g, ' ')}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge
                        variant={
                          row.status === 'ACTIVE'
                            ? 'success'
                            : row.status === 'PAUSED'
                              ? 'warning'
                              : 'default'
                        }
                      >
                        {row.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      {row.impressions.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3">
                      {row.clicks.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">{row.ctrPercent}%</td>
                    <td className="py-2.5 px-3 font-semibold">{row.leadsCount}</td>
                    <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400">
                      {row.conversionRatePercent}%
                    </td>
                    <td className="py-2.5 px-3">{formatINR(row.spent)}</td>
                    <td className="py-2.5 pl-3 font-semibold">
                      {formatINR(row.costPerLead)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
