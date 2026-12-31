import React from 'react';
import { RotateCcw } from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';
import {
  REPORT_INTERVAL_OPTIONS,
  REPORT_TYPE_OPTIONS,
  type MarketingReportFilters,
  type MarketingReportInterval,
  type MarketingReportType,
} from '@/features/marketing/services/marketingReport.service';
import type { MarketingCampaign } from '@/types';

export interface ReportFiltersProps {
  filters: MarketingReportFilters;
  campaigns: MarketingCampaign[];
  onChange: (next: MarketingReportFilters) => void;
  onReset: () => void;
}

export const ReportFilters: React.FC<ReportFiltersProps> = ({
  filters,
  campaigns,
  onChange,
  onReset,
}) => {
  const hasCustomFilters =
    filters.reportType !== 'CAMPAIGN_PERFORMANCE' ||
    filters.interval !== 'daily' ||
    Boolean(filters.campaignId) ||
    Boolean(filters.startDate) ||
    Boolean(filters.endDate);

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Report Type</span>
        <Select
          aria-label="Report type filter"
          value={filters.reportType}
          onChange={(e) =>
            onChange({
              ...filters,
              reportType: e.target.value as MarketingReportType,
            })
          }
          className="w-56"
        >
          {REPORT_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      </label>

      <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Period Granularity</span>
        <Select
          aria-label="Report interval filter"
          value={filters.interval}
          onChange={(e) =>
            onChange({
              ...filters,
              interval: e.target.value as MarketingReportInterval,
            })
          }
          className="w-36"
        >
          {REPORT_INTERVAL_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      </label>

      <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Campaign</span>
        <Select
          aria-label="Report campaign filter"
          value={filters.campaignId || 'ALL'}
          onChange={(e) =>
            onChange({
              ...filters,
              campaignId: e.target.value === 'ALL' ? undefined : e.target.value,
            })
          }
          className="w-52"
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
          aria-label="Report start date"
          type="date"
          value={filters.startDate ?? ''}
          onChange={(e) =>
            onChange({
              ...filters,
              startDate: e.target.value || undefined,
            })
          }
          className="w-40"
        />
      </label>

      <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>To Date</span>
        <Input
          aria-label="Report end date"
          type="date"
          value={filters.endDate ?? ''}
          onChange={(e) =>
            onChange({
              ...filters,
              endDate: e.target.value || undefined,
            })
          }
          className="w-40"
        />
      </label>

      {hasCustomFilters && (
        <Button
          size="sm"
          variant="ghost"
          onClick={onReset}
          aria-label="Reset report filters"
        >
          <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset Report Filters
        </Button>
      )}
    </div>
  );
};
