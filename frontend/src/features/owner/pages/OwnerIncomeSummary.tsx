import React, { useEffect, useState } from 'react';
import { Building2, IndianRupee, TrendingDown, TrendingUp } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { DataTable, StatCard } from '@/components/dashboard';
import { Button, Card } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface PropertyIncomeItem {
  propertyId: string;
  propertyTitle: string;
  city: string;
  rentalIncome: number;
  expenses: number;
  netIncome: number;
}

interface IncomeSummaryResponse {
  summary: {
    propertyCount: number;
    totalRentalIncome: number;
    totalExpenses: number;
    netIncome: number;
  };
  properties: PropertyIncomeItem[];
}

export const OwnerIncomeSummary: React.FC = () => {
  const [data, setData] = useState<IncomeSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<IncomeSummaryResponse>('/owner/income-summary');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load income summary');
      }
      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load income summary');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSummary();
  }, []);

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading income summary…</p>;
  }

  if (error || !data) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error ?? 'Income summary unavailable'}</p>
        <Button variant="outline" onClick={() => void loadSummary()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Property Income Summary"
        subtitle="Total rental income, property expenses, and net income breakdown."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Properties" value={data.summary.propertyCount} icon={<Building2 className="h-5 w-5" />} />
        <StatCard title="Rental Income" value={formatINR(data.summary.totalRentalIncome)} icon={<TrendingUp className="h-5 w-5" />} accent="gold" />
        <StatCard title="Total Expenses" value={formatINR(data.summary.totalExpenses)} icon={<TrendingDown className="h-5 w-5" />} accent="amber" />
        <StatCard title="Net Income" value={formatINR(data.summary.netIncome)} icon={<IndianRupee className="h-5 w-5" />} accent="navy" />
      </div>
      <DataTable
        data={data.properties as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'city', header: 'City', sortable: true },
          { key: 'rentalIncome', header: 'Rental Income', render: (r) => formatINR(Number(r.rentalIncome)) },
          { key: 'expenses', header: 'Expenses', render: (r) => formatINR(Number(r.expenses)) },
          { key: 'netIncome', header: 'Net Income', render: (r) => formatINR(Number(r.netIncome)) },
        ]}
      />
    </div>
  );
};

export default OwnerIncomeSummary;
