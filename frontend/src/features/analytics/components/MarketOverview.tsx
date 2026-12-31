import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Input, Select } from '@/components/ui';
import { CATEGORY_LABELS } from '@/constants';
import { MarketStatistics } from '@/features/analytics/components/MarketStatistics';
import { PropertyDistributionChart } from '@/features/analytics/components/PropertyDistributionChart';
import {
  marketAnalyticsService,
  type CategoryDistributionItem,
  type LocationStatItem,
  type MarketOverviewMetrics,
  type MonthlyMarketTrendItem,
} from '@/features/analytics/services/marketAnalytics.service';
import { formatINR } from '@/utils';

const EMPTY_OVERVIEW: MarketOverviewMetrics = {
  totalPublishedProperties: 0,
  totalSaleProperties: 0,
  totalRentalProperties: 0,
  averageSellingPrice: 0,
  averageMonthlyRentalPrice: 0,
};

export const MarketOverview: React.FC = () => {
  const [category, setCategory] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [overview, setOverview] = useState<MarketOverviewMetrics>(EMPTY_OVERVIEW);
  const [byCategory, setByCategory] = useState<CategoryDistributionItem[]>([]);
  const [topLocations, setTopLocations] = useState<LocationStatItem[]>([]);
  const [trends, setTrends] = useState<MonthlyMarketTrendItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const filters = {
      category: category !== 'ALL' ? category : undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    };

    const [overviewRes, distRes, trendRes] = await Promise.all([
      marketAnalyticsService.getMarketOverview(filters),
      marketAnalyticsService.getPropertyDistribution(filters),
      marketAnalyticsService.getMarketTrends(filters),
    ]);

    if (!overviewRes.success || !overviewRes.data) {
      const msg =
        overviewRes.error ?? overviewRes.message ?? 'Unable to load market analytics';
      setErrorMsg(msg);
      toast.error(msg);
      setLoading(false);
      return;
    }

    setOverview(overviewRes.data.overview);
    setTopLocations(overviewRes.data.topLocations);
    setByCategory(distRes.success && distRes.data ? distRes.data.byCategory : []);
    setTrends(trendRes.success && trendRes.data ? trendRes.data.items : []);
    setLoading(false);
  }, [category, startDate, endDate]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const hasFilters = category !== 'ALL' || Boolean(startDate) || Boolean(endDate);

  return (
    <div className="space-y-6">
      <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Property Category</span>
            <Select
              aria-label="Market analytics category filter"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-48"
            >
              <option value="ALL">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>From Date</span>
            <Input
              aria-label="Market analytics start date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-40"
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>To Date</span>
            <Input
              aria-label="Market analytics end date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-40"
            />
          </label>

          {hasFilters && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setCategory('ALL');
                setStartDate('');
                setEndDate('');
              }}
              aria-label="Reset market filters"
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset Filters
            </Button>
          )}
        </div>

        <span className="text-xs text-slate-500">
          Published properties only &bull; Archived &amp; draft listings excluded
        </span>
      </Card>

      {errorMsg && (
        <Card className="p-4 text-xs text-red-600 dark:text-red-400">
          {errorMsg}
        </Card>
      )}

      <MarketStatistics overview={overview} />

      <PropertyDistributionChart
        byCategory={byCategory}
        byLocation={topLocations}
        trends={trends}
      />

      <Card className="overflow-hidden p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <MapPin className="h-4 w-4 text-[#059669]" />
            Top Locations Summary
          </h3>
          <span className="text-xs text-slate-500">
            {topLocations.length} market{topLocations.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <p className="py-4 text-center text-xs text-slate-500">
            Loading property market analytics...
          </p>
        ) : topLocations.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            No published property records match the selected filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className="w-full text-left text-xs"
              aria-label="Top market locations"
            >
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3 font-semibold">City</th>
                  <th className="py-2 px-3 font-semibold">State</th>
                  <th className="py-2 px-3 font-semibold">Published</th>
                  <th className="py-2 px-3 font-semibold">For Sale</th>
                  <th className="py-2 px-3 font-semibold">For Rent</th>
                  <th className="py-2 px-3 font-semibold">Avg Sale Price</th>
                  <th className="py-2 pl-3 font-semibold">Avg Monthly Rent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {topLocations.map((loc) => (
                  <tr
                    key={loc.city}
                    data-testid={`location-row-${loc.city}`}
                  >
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                      {loc.city}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                      {loc.state}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">{loc.totalCount}</td>
                    <td className="py-2.5 px-3">{loc.saleCount}</td>
                    <td className="py-2.5 px-3">{loc.rentCount}</td>
                    <td className="py-2.5 px-3">
                      {loc.saleCount > 0 ? formatINR(loc.averageSalePrice) : '—'}
                    </td>
                    <td className="py-2.5 pl-3">
                      {loc.rentCount > 0
                        ? formatINR(loc.averageMonthlyRentalPrice, 'RENT')
                        : '—'}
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
