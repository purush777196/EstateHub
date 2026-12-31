import React from 'react';
import { ChartCard } from '@/components/dashboard';
import type {
  CategoryDistributionItem,
  LocationStatItem,
  MonthlyMarketTrendItem,
} from '@/features/analytics/services/marketAnalytics.service';

export interface PropertyDistributionChartProps {
  byCategory: CategoryDistributionItem[];
  byLocation: LocationStatItem[];
  trends: MonthlyMarketTrendItem[];
}

export const PropertyDistributionChart: React.FC<PropertyDistributionChartProps> = ({
  byCategory,
  byLocation,
  trends,
}) => {
  const categoryData =
    byCategory.length > 0
      ? byCategory.map((item) => ({
          category:
            item.label.length > 14 ? `${item.label.slice(0, 12)}...` : item.label,
          sale: item.saleCount,
          rent: item.rentCount,
        }))
      : [{ category: 'No Data', sale: 0, rent: 0 }];

  const locationData =
    byLocation.length > 0
      ? byLocation.slice(0, 8).map((loc) => ({
          city: loc.city.length > 12 ? `${loc.city.slice(0, 10)}...` : loc.city,
          listings: loc.totalCount,
        }))
      : [{ city: 'No Data', listings: 0 }];

  const trendData =
    trends.length > 0
      ? trends.map((pt) => ({
          period: pt.period,
          added: pt.totalAdded,
          cumulative: pt.cumulativeListings,
        }))
      : [{ period: 'No Data', added: 0, cumulative: 0 }];

  return (
    <div className="space-y-4" data-testid="property-distribution-charts">
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Property Category Distribution"
          subtitle="Published sale vs rental inventory across property categories"
          type="bar"
          data={categoryData}
          xKey="category"
          series={[
            { key: 'sale', label: 'For Sale', color: '#059669' },
            { key: 'rent', label: 'For Rent', color: '#D4AF37' },
          ]}
        />

        <ChartCard
          title="Top Locations by Listing Count"
          subtitle="Leading Indian real estate markets by published supply"
          type="bar"
          data={locationData}
          xKey="city"
          series={[
            { key: 'listings', label: 'Published Listings', color: '#0F172A' },
          ]}
        />
      </div>

      <ChartCard
        title="Monthly Listing Growth Trends"
        subtitle="Monthly published additions and cumulative inventory trajectory"
        type="line"
        data={trendData}
        xKey="period"
        series={[
          { key: 'added', label: 'Monthly Additions', color: '#0284C7' },
          { key: 'cumulative', label: 'Cumulative Listings', color: '#059669' },
        ]}
      />
    </div>
  );
};
