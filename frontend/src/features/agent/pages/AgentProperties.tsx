import React, { useEffect, useState } from 'react';
import { Eye, Search } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface AssignedProperty {
  id: string;
  title: string;
  description: string;
  listingType: 'SALE' | 'RENT';
  category: string;
  status: string;
  price: number;
  builtUpArea: number;
  bedrooms: number;
  bathrooms: number;
  addressLine: string;
  city: string;
  state: string;
}

export const AgentProperties: React.FC = () => {
  const [properties, setProperties] = useState<AssignedProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<AssignedProperty | null>(null);

  const loadProperties = async (searchValue = search, statusValue = status) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set('search', searchValue.trim());
      if (statusValue) params.set('status', statusValue);
      const query = params.toString() ? `?${params.toString()}` : '';
      const result = await backendApiClient.get<AssignedProperty[]>(`/agent/properties${query}`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load properties');
      }
      setProperties(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load properties');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProperties();
  }, []);

  const viewDetails = async (id: string) => {
    try {
      const result = await backendApiClient.get<AssignedProperty>(`/agent/properties/${id}`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Property details unavailable');
      }
      setSelected(result.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load property details');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assigned Properties"
        subtitle="View and filter properties assigned to you."
      />

      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadProperties(search, status);
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <Input
            placeholder="Search by title, city, or address"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="APPROVED">Approved</option>
            <option value="DRAFT">Draft</option>
            <option value="SOLD">Sold</option>
            <option value="RENTED">Rented</option>
          </Select>
          <Button type="submit" variant="secondary">
            <Search className="h-4 w-4" /> Filter
          </Button>
        </form>
      </Card>

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading assigned properties…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadProperties()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={properties as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'title', header: 'Property', sortable: true },
            { key: 'city', header: 'Location', sortable: true },
            {
              key: 'price',
              header: 'Price',
              render: (r) => formatINR(Number(r.price), (r as unknown as AssignedProperty).listingType),
            },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
            {
              key: 'details',
              header: 'Details',
              render: (r) => (
                <Button size="sm" variant="outline" onClick={() => void viewDetails(String(r.id))}>
                  <Eye className="h-4 w-4" /> View
                </Button>
              ),
            },
          ]}
        />
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title ?? 'Property Details'}
      >
        {selected && (
          <div className="space-y-2 text-sm text-slate-700">
            <p><span className="font-medium">Location:</span> {selected.addressLine}, {selected.city}, {selected.state}</p>
            <p><span className="font-medium">Price:</span> {formatINR(selected.price, selected.listingType)}</p>
            <p><span className="font-medium">Category:</span> {selected.category}</p>
            <p><span className="font-medium">Area:</span> {selected.builtUpArea} sq ft</p>
            <p><span className="font-medium">Beds / Baths:</span> {selected.bedrooms} / {selected.bathrooms}</p>
            <p><span className="font-medium">Status:</span> {selected.status}</p>
            <p className="pt-2 text-slate-600">{selected.description}</p>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AgentProperties;
