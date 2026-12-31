import React, { useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface TenantDirectoryItem {
  id: string;
  tenantId: string;
  tenantName: string;
  email: string;
  phone: string;
  propertyTitle: string;
  city: string;
  moveInDate: string;
  leaseDurationMonths: number;
  monthlyRent: number;
  status: string;
}

interface TenantHistoryItem {
  id: string;
  propertyTitle: string;
  city: string;
  moveInDate: string;
  leaseDurationMonths: number;
  monthlyRent: number;
  status: string;
}

export const OwnerTenantDirectory: React.FC = () => {
  const [tenants, setTenants] = useState<TenantDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<TenantHistoryItem[]>([]);
  const [selectedTenantName, setSelectedTenantName] = useState('');

  const loadTenants = async (searchValue = search, statusValue = status) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set('search', searchValue.trim());
      if (statusValue) params.set('status', statusValue);
      const query = params.toString() ? `?${params.toString()}` : '';
      const result = await backendApiClient.get<TenantDirectoryItem[]>(`/owner/tenants${query}`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load tenant directory');
      }
      setTenants(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tenant directory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTenants();
  }, []);

  const viewHistory = async (item: TenantDirectoryItem) => {
    try {
      const result = await backendApiClient.get<TenantHistoryItem[]>(
        `/owner/tenants/${item.tenantId}/history`,
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not load tenancy history');
      }
      setSelectedTenantName(item.tenantName);
      setHistoryItems(result.data);
      setHistoryOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load tenancy history');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenant Directory & History"
        subtitle="View tenants across your rental properties and inspect authorized tenancy history."
      />

      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadTenants(search, status);
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <Input
            placeholder="Search name, phone, email, or property"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="APPROVED">Approved / Active</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="REJECTED">Rejected</option>
            <option value="WITHDRAWN">Withdrawn</option>
          </Select>
          <Button type="submit" variant="secondary">
            <Search className="h-4 w-4" /> Filter Tenants
          </Button>
        </form>
      </Card>

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading tenant directory…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadTenants()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={tenants as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'tenantName', header: 'Tenant', sortable: true },
            { key: 'phone', header: 'Phone' },
            { key: 'propertyTitle', header: 'Property', sortable: true },
            { key: 'city', header: 'City' },
            { key: 'monthlyRent', header: 'Rent', render: (r) => formatINR(Number(r.monthlyRent), 'RENT') },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
            {
              key: 'history',
              header: 'History',
              render: (r) => (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void viewHistory(r as unknown as TenantDirectoryItem)}
                >
                  <History className="h-4 w-4" /> View History
                </Button>
              ),
            },
          ]}
        />
      )}

      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={`Tenancy History: ${selectedTenantName}`}
      >
        <DataTable
          data={historyItems as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'propertyTitle', header: 'Property' },
            { key: 'city', header: 'City' },
            { key: 'monthlyRent', header: 'Rent', render: (r) => formatINR(Number(r.monthlyRent), 'RENT') },
            { key: 'leaseDurationMonths', header: 'Term (mo)' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          ]}
        />
      </Modal>
    </div>
  );
};

export default OwnerTenantDirectory;
