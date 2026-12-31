import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Home, Users } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable, StatCard } from '@/components/dashboard';
import { Badge, Button, Card } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface OccupancyItem {
  id: string;
  title: string;
  city: string;
  monthlyRent: number;
  propertyStatus: string;
  occupancyStatus: 'OCCUPIED' | 'VACANT';
  activeLeaseCount: number;
  derivedFromLease: boolean;
}

interface OccupancyResponse {
  summary: {
    totalProperties: number;
    occupiedCount: number;
    vacantCount: number;
    occupancyRate: number;
  };
  properties: OccupancyItem[];
}

export const OwnerOccupancy: React.FC = () => {
  const [data, setData] = useState<OccupancyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOccupancy = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<OccupancyResponse>('/owner/occupancy');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load occupancy data');
      }
      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load occupancy data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOccupancy();
  }, []);

  const syncOccupancy = async (item: OccupancyItem, occupancyStatus: 'OCCUPIED' | 'VACANT') => {
    try {
      const result = await backendApiClient.patch<OccupancyItem>(`/owner/occupancy/${item.id}`, {
        occupancyStatus,
      });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Occupancy update rejected');
      }
      toast.success(`Occupancy updated to ${occupancyStatus}`);
      await loadOccupancy();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update occupancy');
    }
  };

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading occupancy status…</p>;
  }

  if (error || !data) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error ?? 'Occupancy data unavailable'}</p>
        <Button variant="outline" onClick={() => void loadOccupancy()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Property Occupancy"
        subtitle="Occupancy is derived from active approved leases to prevent inconsistent status updates."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Rentals" value={data.summary.totalProperties} icon={<Building2 className="h-5 w-5" />} />
        <StatCard title="Occupied" value={data.summary.occupiedCount} icon={<CheckCircle2 className="h-5 w-5" />} accent="gold" />
        <StatCard title="Vacant" value={data.summary.vacantCount} icon={<Home className="h-5 w-5" />} accent="navy" />
        <StatCard title="Occupancy Rate" value={`${data.summary.occupancyRate}%`} icon={<Users className="h-5 w-5" />} accent="amber" />
      </div>
      <DataTable
        data={data.properties as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Property', sortable: true },
          { key: 'city', header: 'City', sortable: true },
          { key: 'monthlyRent', header: 'Monthly Rent', render: (r) => formatINR(Number(r.monthlyRent), 'RENT') },
          { key: 'activeLeaseCount', header: 'Active Leases' },
          {
            key: 'occupancyStatus',
            header: 'Occupancy',
            render: (r) => (
              <Badge variant={r.occupancyStatus === 'OCCUPIED' ? 'success' : 'warning'}>
                {String(r.occupancyStatus)}
              </Badge>
            ),
          },
          {
            key: 'sync',
            header: 'Sync Status',
            render: (r) => {
              const item = r as unknown as OccupancyItem;
              const target = item.occupancyStatus === 'OCCUPIED' ? 'VACANT' : 'OCCUPIED';
              return (
                <Button size="sm" variant="outline" onClick={() => void syncOccupancy(item, target)}>
                  Mark {target === 'OCCUPIED' ? 'Occupied' : 'Vacant'}
                </Button>
              );
            },
          },
        ]}
      />
    </div>
  );
};

export default OwnerOccupancy;
