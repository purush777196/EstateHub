import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bell, IndianRupee } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable, StatCard } from '@/components/dashboard';
import { Button, Card } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface OverdueItem {
  leaseId: string;
  propertyTitle: string;
  city: string;
  tenantName: string;
  overdueAmount: number;
  daysOverdue: number;
}

interface OverdueResponse {
  summary: {
    overdueCount: number;
    totalOverdueAmount: number;
  };
  items: OverdueItem[];
}

export const OwnerOverdueRent: React.FC = () => {
  const [data, setData] = useState<OverdueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverdue = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<OverdueResponse>('/owner/overdue-rent');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load overdue rent');
      }
      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load overdue rent');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverdue();
  }, []);

  const sendReminder = async (leaseId: string) => {
    try {
      const result = await backendApiClient.post(`/owner/overdue-rent/${leaseId}/remind`, {
        optInConfirmed: true,
      });
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not send reminder');
      }
      toast.success('Overdue rent reminder sent.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send reminder');
    }
  };

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading overdue rent…</p>;
  }

  if (error || !data) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error ?? 'Overdue rent unavailable'}</p>
        <Button variant="outline" onClick={() => void loadOverdue()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overdue Rent & Reminders"
        subtitle="Track overdue balances and send opt-in rent reminders (deduplicated daily)."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard title="Overdue Leases" value={data.summary.overdueCount} icon={<AlertTriangle className="h-5 w-5" />} accent="amber" />
        <StatCard title="Total Overdue" value={formatINR(data.summary.totalOverdueAmount)} icon={<IndianRupee className="h-5 w-5" />} accent="navy" />
      </div>
      <DataTable
        data={data.items as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'tenantName', header: 'Tenant', sortable: true },
          { key: 'overdueAmount', header: 'Overdue Amount', render: (r) => formatINR(Number(r.overdueAmount)) },
          { key: 'daysOverdue', header: 'Days Overdue' },
          {
            key: 'remind',
            header: 'Action',
            render: (r) => (
              <Button size="sm" variant="secondary" onClick={() => void sendReminder(String(r.leaseId))}>
                <Bell className="h-3.5 w-3.5" /> Send Reminder
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
};

export default OwnerOverdueRent;
