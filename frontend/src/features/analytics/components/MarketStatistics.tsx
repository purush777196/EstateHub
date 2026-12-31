import React from 'react';
import { Building2, Home, IndianRupee, KeyRound, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui';
import type { MarketOverviewMetrics } from '@/features/analytics/services/marketAnalytics.service';
import { formatINR } from '@/utils';

export interface MarketStatisticsProps {
  overview: MarketOverviewMetrics;
}

export const MarketStatistics: React.FC<MarketStatisticsProps> = ({
  overview,
}) => {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      data-testid="market-statistics-grid"
    >
      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Published Properties</p>
          <p
            className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white"
            data-testid="metric-published-total"
          >
            {overview.totalPublishedProperties}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Active marketplace stock</p>
        </div>
        <Building2 className="h-5 w-5 shrink-0 text-[#059669]" />
      </Card>

      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Available for Sale</p>
          <p
            className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white"
            data-testid="metric-sale-total"
          >
            {overview.totalSaleProperties}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Purchase &amp; commercial</p>
        </div>
        <Home className="h-5 w-5 shrink-0 text-sky-600" />
      </Card>

      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Rental Properties</p>
          <p
            className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white"
            data-testid="metric-rent-total"
          >
            {overview.totalRentalProperties}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Monthly lease listings</p>
        </div>
        <KeyRound className="h-5 w-5 shrink-0 text-amber-500" />
      </Card>

      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Avg Selling Price</p>
          <p
            className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white"
            data-testid="metric-avg-sale"
          >
            {formatINR(overview.averageSellingPrice)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Sale listings only</p>
        </div>
        <TrendingUp className="h-5 w-5 shrink-0 text-emerald-600" />
      </Card>

      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <p className="text-xs font-medium text-slate-500">Avg Monthly Rent</p>
          <p
            className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white"
            data-testid="metric-avg-rent"
          >
            {overview.totalRentalProperties > 0
              ? formatINR(overview.averageMonthlyRentalPrice, 'RENT')
              : formatINR(0, 'RENT')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Rental listings only</p>
        </div>
        <IndianRupee className="h-5 w-5 shrink-0 text-[#D4AF37]" />
      </Card>
    </div>
  );
};
