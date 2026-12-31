import React from 'react';
import { ChartCard } from '@/components/dashboard';
import { Button } from '@/components/ui';
import type {
  CampaignPerformanceRow,
  PerformanceGranularity,
  PerformanceTrendPoint,
} from '@/features/marketing/services/performance.service';

export interface CampaignTrendChartProps {
  trends: PerformanceTrendPoint[];
  campaigns: CampaignPerformanceRow[];
  granularity: PerformanceGranularity;
  onGranularityChange: (granularity: PerformanceGranularity) => void;
}

export const CampaignTrendChart: React.FC<CampaignTrendChartProps> = ({
  trends,
  campaigns,
  granularity,
  onGranularityChange,
}) => {
  const trendChartData =
    trends.length > 0
      ? trends.map((pt) => ({
          period: pt.period,
          clicks: pt.clicks,
          leads: pt.leads,
          converted: pt.converted,
        }))
      : [{ period: 'No Data', clicks: 0, leads: 0, converted: 0 }];

  const comparisonData =
    campaigns.length > 0
      ? campaigns.slice(0, 6).map((c) => ({
          campaign: c.name.length > 16 ? `${c.name.slice(0, 14)}...` : c.name,
          clicks: c.clicks,
          leads: c.leadsCount,
        }))
      : [{ campaign: 'No Campaigns', clicks: 0, leads: 0 }];

  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="campaign-trend-charts">
      <ChartCard
        title="Campaign Performance Trends"
        subtitle={`Tracked clicks & lead events (${granularity} breakdown)`}
        type="line"
        data={trendChartData}
        xKey="period"
        series={[
          { key: 'clicks', label: 'Clicks', color: '#0284C7' },
          { key: 'leads', label: 'Leads', color: '#059669' },
          { key: 'converted', label: 'Converted', color: '#D4AF37' },
        ]}
        action={
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant={granularity === 'daily' ? 'primary' : 'outline'}
              onClick={() => onGranularityChange('daily')}
              aria-label="Daily trends"
            >
              Daily
            </Button>
            <Button
              size="sm"
              variant={granularity === 'monthly' ? 'primary' : 'outline'}
              onClick={() => onGranularityChange('monthly')}
              aria-label="Monthly trends"
            >
              Monthly
            </Button>
          </div>
        }
      />

      <ChartCard
        title="Campaign-Wise Performance Comparison"
        subtitle="Clicks vs generated leads across active and historical campaigns"
        type="bar"
        data={comparisonData}
        xKey="campaign"
        series={[
          { key: 'clicks', label: 'Clicks', color: '#0F172A' },
          { key: 'leads', label: 'Leads', color: '#059669' },
        ]}
      />
    </div>
  );
};
