import React from 'react';
import {
  Eye,
  IndianRupee,
  MousePointerClick,
  Percent,
  Wallet,
} from 'lucide-react';
import { Card } from '@/components/ui';
import type { PerformanceSummary } from '@/features/marketing/services/performance.service';
import { formatINR } from '@/utils';

export interface PerformanceMetricsProps {
  summary: PerformanceSummary;
}

export const PerformanceMetrics: React.FC<PerformanceMetricsProps> = ({
  summary,
}) => {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      data-testid="performance-metrics-grid"
    >
      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Impressions &amp; Clicks</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
            {summary.totalImpressions.toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {summary.totalClicks.toLocaleString('en-IN')} clicks
          </p>
        </div>
        <Eye className="h-5 w-5 shrink-0 text-[#059669]" />
      </Card>

      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Click-Through Rate</p>
          <p
            className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white"
            data-testid="perf-ctr"
          >
            {summary.ctrPercent}%
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Clicks / Impressions</p>
        </div>
        <MousePointerClick className="h-5 w-5 shrink-0 text-sky-600" />
      </Card>

      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Conversion Rate</p>
          <p
            className="mt-1 font-display text-xl font-bold text-emerald-700 dark:text-emerald-400"
            data-testid="perf-conversion-rate"
          >
            {summary.conversionRatePercent}%
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {summary.convertedLeads} / {summary.totalLeads} leads
          </p>
        </div>
        <Percent className="h-5 w-5 shrink-0 text-emerald-600" />
      </Card>

      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Cost Per Lead (CPL)</p>
          <p
            className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white"
            data-testid="perf-cpl"
          >
            {formatINR(summary.costPerLead)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {summary.totalLeads > 0 ? 'Avg spend per lead' : 'No leads tracked'}
          </p>
        </div>
        <IndianRupee className="h-5 w-5 shrink-0 text-amber-500" />
      </Card>

      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Expenditure Summary</p>
          <p
            className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white"
            data-testid="perf-expenditure"
          >
            {formatINR(summary.totalSpent)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            of {formatINR(summary.totalBudget)} budget
          </p>
        </div>
        <Wallet className="h-5 w-5 shrink-0 text-slate-600 dark:text-slate-300" />
      </Card>
    </div>
  );
};
