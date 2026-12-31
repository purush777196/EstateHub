import React from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import { ChartCard } from '@/components/dashboard';
import { Badge, Card } from '@/components/ui';
import type {
  AudienceDistributionPayload,
  AudienceSegment,
} from '@/features/marketing/services/audience.service';

export interface AudienceDistributionProps {
  segments: AudienceSegment[];
  distribution: AudienceDistributionPayload;
  totalMatchingAudience: number;
}

export const AudienceDistribution: React.FC<AudienceDistributionProps> = ({
  segments,
  distribution,
  totalMatchingAudience,
}) => {
  const chartData = distribution.bySegment.map((entry) => ({
    segment: entry.name.length > 18 ? `${entry.name.slice(0, 16)}...` : entry.name,
    audienceCount: entry.audienceCount,
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-3" data-testid="audience-distribution">
      <div className="lg:col-span-2">
        <ChartCard
          title="Audience Segment Distribution"
          subtitle="Aggregate consented preference reach per segment (no personal data exposed)"
          data={
            chartData.length > 0
              ? chartData
              : [{ segment: 'No Segments', audienceCount: 0 }]
          }
          xKey="segment"
          series={[
            { key: 'audienceCount', label: 'Matching Users', color: '#059669' },
          ]}
        />
      </div>

      <Card className="flex flex-col justify-between space-y-4 p-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Aggregate Audience Reach
            </span>
            <Users className="h-4 w-4 text-[#059669]" />
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            {totalMatchingAudience.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-slate-500">
            Across {segments.length} active segment{segments.length === 1 ? '' : 's'}
          </p>

          <div className="space-y-2 pt-2">
            {distribution.byInterest.map((row) => (
              <div
                key={row.category}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-800/60"
              >
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {row.category === 'BUYER'
                    ? 'Buyers Only'
                    : row.category === 'TENANT'
                      ? 'Tenants Only'
                      : 'Buyers & Tenants'}
                </span>
                <Badge variant="success">
                  {row.audienceCount.toLocaleString('en-IN')}
                </Badge>
              </div>
            ))}
          </div>
        </div>

        <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Uses consented non-sensitive preferences only; protected attributes excluded.
        </p>
      </Card>
    </div>
  );
};
