import React from 'react';
import { ChartCard } from '@/components/dashboard';
import { Badge, Card } from '@/components/ui';
import type { MarketingLeadSummary } from '@/features/marketing/services/marketingLead.service';

export interface LeadSourceChartProps {
  summary: MarketingLeadSummary;
}

export const LeadSourceChart: React.FC<LeadSourceChartProps> = ({ summary }) => {
  const chartData = summary.bySource.map((src) => ({
    source: src.label,
    totalLeads: src.leadCount,
    converted: src.convertedCount,
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-3" data-testid="lead-source-chart">
      <div className="lg:col-span-2">
        <ChartCard
          title="Lead Source Distribution"
          subtitle="Total vs converted consented leads across marketing acquisition sources"
          data={chartData}
          xKey="source"
          series={[
            { key: 'totalLeads', label: 'Total Leads', color: '#059669' },
            { key: 'converted', label: 'Converted', color: '#D4AF37' },
          ]}
        />
      </div>

      <Card className="space-y-3 p-4">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
          Campaign-Wise Lead Count
        </h4>
        {summary.byCampaign.length === 0 ? (
          <p className="text-xs text-slate-500">No campaigns available yet.</p>
        ) : (
          <div className="space-y-2">
            {summary.byCampaign.map((item) => (
              <div
                key={item.campaignId}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                    {item.campaignName}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {item.convertedCount} converted ({item.conversionRatePercent}%)
                  </p>
                </div>
                <Badge variant="gold">{item.leadCount} leads</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
