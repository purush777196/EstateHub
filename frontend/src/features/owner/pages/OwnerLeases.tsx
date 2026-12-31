import React, { useEffect, useState } from 'react';
import { Check, History, X } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Modal, StatusBadge } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface OwnerLeaseItem {
  id: string;
  propertyTitle: string;
  city: string;
  tenantName: string;
  monthlyRent: number;
  startDate: string;
  endDate: string;
  leaseDurationMonths: number;
  status: string;
}

interface LeaseHistoryItem {
  id: string;
  action: string;
  createdAt: string;
  metadata?: { note?: string | null; newDurationMonths?: number; newMonthlyRent?: number };
}

export const OwnerLeases: React.FC = () => {
  const [leases, setLeases] = useState<OwnerLeaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<LeaseHistoryItem[]>([]);

  const loadLeases = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<OwnerLeaseItem[]>('/owner/leases');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load leases');
      }
      setLeases(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load leases');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLeases();
  }, []);

  const decideRenewal = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const result = await backendApiClient.patch(`/owner/leases/${id}/renewal`, {
        decision,
        ...(decision === 'APPROVED' ? { newDurationMonths: 12 } : {}),
      });
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not update lease renewal');
      }
      toast.success(`Lease renewal ${decision.toLowerCase()}.`);
      await loadLeases();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update lease renewal');
    }
  };

  const viewHistory = async (id: string) => {
    try {
      const result = await backendApiClient.get<LeaseHistoryItem[]>(`/owner/leases/${id}/history`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not load renewal history');
      }
      setHistory(result.data);
      setHistoryOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load renewal history');
    }
  };

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading leases…</p>;
  }

  if (error) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error}</p>
        <Button variant="outline" onClick={() => void loadLeases()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lease Management & Renewals"
        subtitle="Review active leases, approve or reject renewals, and inspect decision history."
      />
      <DataTable
        data={leases as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'tenantName', header: 'Tenant', sortable: true },
          { key: 'monthlyRent', header: 'Rent', render: (r) => formatINR(Number(r.monthlyRent), 'RENT') },
          { key: 'leaseDurationMonths', header: 'Term (mo)' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => void decideRenewal(String(r.id), 'APPROVED')}>
                  <Check className="h-3.5 w-3.5" /> Approve Renewal
                </Button>
                <Button size="sm" variant="outline" onClick={() => void decideRenewal(String(r.id), 'REJECTED')}>
                  <X className="h-3.5 w-3.5" /> Reject
                </Button>
                <Button size="sm" variant="outline" onClick={() => void viewHistory(String(r.id))}>
                  <History className="h-3.5 w-3.5" /> History
                </Button>
              </div>
            ),
          },
        ]}
      />
      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="Lease Renewal Decision History">
        <DataTable
          data={history as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'action', header: 'Decision' },
            { key: 'createdAt', header: 'Date', render: (r) => new Date(String(r.createdAt)).toLocaleDateString() },
          ]}
        />
      </Modal>
    </div>
  );
};

export default OwnerLeases;
