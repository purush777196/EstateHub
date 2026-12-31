import React, { useCallback, useEffect, useState } from 'react';
import { FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Card } from '@/components/ui';
import { ExportReportButton } from '@/features/marketing/components/ExportReportButton';
import { ReportFilters } from '@/features/marketing/components/ReportFilters';
import {
  marketingReportService,
  REPORT_TYPE_OPTIONS,
  type MarketingReportFilters,
  type MarketingReportPayload,
} from '@/features/marketing/services/marketingReport.service';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

const DEFAULT_FILTERS: MarketingReportFilters = {
  reportType: 'CAMPAIGN_PERFORMANCE',
  interval: 'daily',
};

export const MarketingReports: React.FC = () => {
  const { campaigns } = usePropertyStore();
  const [filters, setFilters] = useState<MarketingReportFilters>(DEFAULT_FILTERS);
  const [report, setReport] = useState<MarketingReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await marketingReportService.generateReport(filters);
    if (res.success && res.data) {
      setReport(res.data);
    } else {
      const msg = res.error ?? res.message ?? 'Unable to generate marketing report';
      setErrorMsg(msg);
      toast.error(msg);
    }
    setLoading(false);
  }, [filters]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const activeReportTitle =
    REPORT_TYPE_OPTIONS.find((opt) => opt.value === filters.reportType)?.label ??
    'Marketing Report';

  return (
    <div className="space-y-4" data-testid="marketing-reports-section">
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <FileSpreadsheet className="h-4 w-4 text-[#059669]" />
              Marketing Reports &amp; CSV Export
            </h3>
            <p className="text-xs text-slate-500">
              Preview aggregate campaign performance, lead conversion, and expenditure reports without exposing personal customer data.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold">{filters.interval.toUpperCase()}</Badge>
            <ExportReportButton
              filters={filters}
              disabled={loading || Boolean(errorMsg) || !report || report.rows.length === 0}
            />
          </div>
        </div>

        <ReportFilters
          filters={filters}
          campaigns={campaigns}
          onChange={setFilters}
          onReset={() => setFilters(DEFAULT_FILTERS)}
        />

        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          CSV exports sanitize spreadsheet formula characters and exclude sensitive customer details.
        </p>
      </Card>

      {errorMsg ? (
        <Card className="p-4 text-xs text-red-600 dark:text-red-400">
          {errorMsg}
        </Card>
      ) : loading || !report ? (
        <Card className="p-6 text-center text-xs text-slate-500">
          Generating marketing report...
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-slate-500">Report Scope</p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {activeReportTitle}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {report.summary.totalCampaigns} campaign(s)
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Lead &amp; Conversion Summary</p>
              <p
                className="mt-1 font-display text-lg font-bold text-emerald-700 dark:text-emerald-400"
                data-testid="report-conversion-summary"
              >
                {report.summary.conversionRatePercent}% ({report.summary.convertedLeads}/
                {report.summary.totalLeads})
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Aggregate consented leads
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Advertising Expenditure</p>
              <p className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                {formatINR(report.summary.totalSpent)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {report.summary.utilizationPercent}% of {formatINR(report.summary.totalBudget)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Avg Cost Per Lead</p>
              <p className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                {formatINR(report.summary.costPerLead)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                CTR: {report.summary.ctrPercent}%
              </p>
            </Card>
          </div>

          {report.periodBreakdown.length > 0 && (
            <Card className="space-y-2 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                {filters.interval.charAt(0).toUpperCase() + filters.interval.slice(1)} Breakdown
              </h4>
              <div className="flex flex-wrap gap-2">
                {report.periodBreakdown.map((item) => (
                  <div
                    key={item.period}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
                    data-testid={`report-period-${item.period}`}
                  >
                    <p className="font-bold text-slate-900 dark:text-white">
                      {item.period}
                    </p>
                    <p className="text-slate-500">
                      {item.leadsCount} leads ({item.convertedLeads} converted) &bull;{' '}
                      {formatINR(item.spentInr)}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="overflow-hidden p-4">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Report Preview Table
              </h4>
              <span className="text-xs text-slate-500">
                {report.rows.length} row{report.rows.length === 1 ? '' : 's'}
              </span>
            </div>

            {report.rows.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No campaign report records match the selected filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table
                  className="w-full text-left text-xs"
                  aria-label="Marketing report preview"
                >
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <th className="py-2 pr-3 font-semibold">Campaign</th>
                      <th className="py-2 px-3 font-semibold">Channel</th>
                      <th className="py-2 px-3 font-semibold">Impressions / Clicks</th>
                      <th className="py-2 px-3 font-semibold">Leads (Conv %)</th>
                      <th className="py-2 px-3 font-semibold">Budget / Spent</th>
                      <th className="py-2 pl-3 font-semibold">CPL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {report.rows.map((row) => (
                      <tr
                        key={row.campaignId}
                        data-testid={`report-preview-row-${row.campaignId}`}
                      >
                        <td className="py-2.5 pr-3">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {row.campaignName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {row.startDate} to {row.endDate} ({row.status})
                          </p>
                        </td>
                        <td className="py-2.5 px-3">
                          {row.channel.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 px-3">
                          {row.impressions.toLocaleString('en-IN')} /{' '}
                          {row.clicks.toLocaleString('en-IN')} ({row.ctrPercent}%)
                        </td>
                        <td className="py-2.5 px-3">
                          {row.leadsCount} ({row.conversionRatePercent}%)
                        </td>
                        <td className="py-2.5 px-3">
                          {formatINR(row.spentInr)} / {formatINR(row.allocatedBudgetInr)}
                        </td>
                        <td className="py-2.5 pl-3 font-semibold">
                          {formatINR(row.costPerLeadInr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};
