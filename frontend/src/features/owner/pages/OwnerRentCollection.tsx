import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, IndianRupee, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { DataTable, StatCard } from '@/components/dashboard';
import { Badge, Button, Card } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface RentItem {
  leaseId: string;
  propertyTitle: string;
  city: string;
  tenantName: string;
  monthlyRent: number;
  rentDue: number;
  rentPaid: number;
  outstanding: number;
  paymentStatus: 'PAID' | 'PENDING';
}

interface RentCollectionResponse {
  summary: {
    activeLeases: number;
    totalRentDue: number;
    totalRentPaid: number;
    totalOutstanding: number;
  };
  items: RentItem[];
}

export const OwnerRentCollection: React.FC = () => {
  const [data, setData] = useState<RentCollectionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRent = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<RentCollectionResponse>('/owner/rent-collection');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load rent collection');
      }
      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rent collection');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRent();
  }, []);

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading rent collection…</p>;
  }

  if (error || !data) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error ?? 'Rent collection unavailable'}</p>
        <Button variant="outline" onClick={() => void loadRent()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rent Collection & Payment Tracking"
        subtitle="Track monthly rent due, paid, and outstanding across active approved leases."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Active Leases" value={data.summary.activeLeases} icon={<Wallet className="h-5 w-5" />} />
        <StatCard title="Total Rent Due" value={formatINR(data.summary.totalRentDue)} icon={<IndianRupee className="h-5 w-5" />} accent="navy" />
        <StatCard title="Rent Paid" value={formatINR(data.summary.totalRentPaid)} icon={<CheckCircle2 className="h-5 w-5" />} accent="gold" />
        <StatCard title="Outstanding" value={formatINR(data.summary.totalOutstanding)} icon={<AlertCircle className="h-5 w-5" />} accent="amber" />
      </div>
      <DataTable
        data={data.items as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'tenantName', header: 'Tenant', sortable: true },
          { key: 'rentDue', header: 'Rent Due', render: (r) => formatINR(Number(r.rentDue)) },
          { key: 'rentPaid', header: 'Paid', render: (r) => formatINR(Number(r.rentPaid)) },
          { key: 'outstanding', header: 'Outstanding', render: (r) => formatINR(Number(r.outstanding)) },
          {
            key: 'paymentStatus',
            header: 'Status',
            render: (r) => (
              <Badge variant={r.paymentStatus === 'PAID' ? 'success' : 'warning'}>
                {String(r.paymentStatus)}
              </Badge>
            ),
          },
        ]}
      />
    </div>
  );
};

export default OwnerRentCollection;
