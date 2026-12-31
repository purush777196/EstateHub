import React, { useEffect, useState } from 'react';
import { Briefcase, CheckCircle2, Clock, IndianRupee } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { Button, Card } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface MonthlyCommission {
  month: string;
  commission: number;
  deals: number;
}

interface AgentAnalyticsResponse {
  summary: {
    totalDeals: number;
    completedDeals: number;
    activeDeals: number;
    totalEarnedCommission: number;
    commissionRatePercent: number;
  };
  monthlyCommissions: MonthlyCommission[];
}

export const AgentAnalytics: React.FC = () => {
  const [data, setData] = useState<AgentAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<AgentAnalyticsResponse>('/agent/analytics');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load analytics');
      }
      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, []);

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading analytics…</p>;
  }

  if (error || !data) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error ?? 'Analytics unavailable'}</p>
        <Button variant="outline" onClick={() => void loadAnalytics()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Commission & Performance Analytics"
        subtitle={`Summary derived from your deals (estimated ${data.summary.commissionRatePercent}% commission on closed deals).`}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Deals" value={data.summary.totalDeals} icon={<Briefcase className="h-5 w-5" />} />
        <StatCard title="Completed Deals" value={data.summary.completedDeals} icon={<CheckCircle2 className="h-5 w-5" />} accent="gold" />
        <StatCard title="Active Deals" value={data.summary.activeDeals} icon={<Clock className="h-5 w-5" />} accent="amber" />
        <StatCard title="Earned Commission" value={formatINR(data.summary.totalEarnedCommission)} icon={<IndianRupee className="h-5 w-5" />} accent="navy" />
      </div>

      <ChartCard
        title="Monthly Earned Commission (INR)"
        data={data.monthlyCommissions}
        xKey="month"
        series={[{ key: 'commission', label: 'Commission', color: '#059669' }]}
      />

      <DataTable
        data={data.monthlyCommissions as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'month', header: 'Month', sortable: true },
          { key: 'deals', header: 'Closed Deals' },
          { key: 'commission', header: 'Commission', render: (r) => formatINR(Number(r.commission)) },
        ]}
      />
    </div>
  );
};

export default AgentAnalytics;
