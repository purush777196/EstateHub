import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface OwnerRentalProperty {
  id: string;
  title: string;
  price: number | string;
  status: string;
  listingType: 'RENT';
  location?: { city?: string; state?: string; pincode?: string | null };
  addressLine?: string;
}

export const OwnerPortfolio: React.FC = () => {
  const [properties, setProperties] = useState<OwnerRentalProperty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('Owner-managed residential rental unit.');
  const [city, setCity] = useState('Hyderabad');
  const [state, setState] = useState('Telangana');
  const [pincode, setPincode] = useState('500033');
  const [addressLine, setAddressLine] = useState('Central Avenue');
  const [rent, setRent] = useState('32000');

  const loadProperties = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<OwnerRentalProperty[]>('/owner/properties');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load rental portfolio');
      }
      setProperties(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rental portfolio');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProperties();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4) {
      toast.error('Enter a property title (at least 4 characters)');
      return;
    }

    setSubmitting(true);
    try {
      const result = await backendApiClient.post<OwnerRentalProperty>('/owner/properties', {
        title: title.trim(),
        description: description.trim(),
        category: 'APARTMENT',
        listingType: 'RENT',
        price: Number(rent),
        builtUpArea: 1450,
        bedrooms: 2,
        bathrooms: 2,
        addressLine: addressLine.trim(),
        city,
        state: state.trim(),
        pincode: pincode.trim(),
        furnishing: 'SEMI_FURNISHED',
        amenities: ['24x7 Security', 'Power Backup'],
      });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not create rental property');
      }
      setProperties((prev) => [result.data!, ...prev]);
      toast.success('Rental property added to portfolio.');
      setTitle('');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create rental property');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const result = await backendApiClient.delete(`/owner/properties/${id}`);
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not delete property');
      }
      setProperties((prev) => prev.filter((item) => item.id !== id));
      toast.success('Rental property deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete property');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rental Property Portfolio"
        subtitle="Create, view, update, and manage your rental units."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Rental Property
          </Button>
        }
      />

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading rental properties…</p>
      ) : error ? (
        <Card>
          <p className="text-sm text-red-600 mb-3">{error}</p>
          <Button variant="outline" onClick={() => void loadProperties()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={properties as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'title', header: 'Property', sortable: true },
            {
              key: 'city',
              header: 'City',
              render: (r) => String((r as unknown as OwnerRentalProperty).location?.city ?? ''),
            },
            {
              key: 'price',
              header: 'Monthly Rent',
              render: (r) => formatINR(Number(r.price), 'RENT'),
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => <StatusBadge status={String(r.status)} />,
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleDelete(String(r.id))}
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              ),
            },
          ]}
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Rental Unit">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
          <Input placeholder="Rental Unit Title *" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Input placeholder="Description *" value={description} onChange={(e) => setDescription(e.target.value)} required />
          <Select value={city} onChange={(e) => setCity(e.target.value)}>
            {SUPPORTED_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
          </Select>
          <Input placeholder="State *" value={state} onChange={(e) => setState(e.target.value)} required />
          <Input placeholder="6-digit PIN code *" value={pincode} onChange={(e) => setPincode(e.target.value)} required />
          <Input placeholder="Address *" value={addressLine} onChange={(e) => setAddressLine(e.target.value)} required />
          <Input type="number" placeholder="Monthly Rent (INR)" value={rent} onChange={(e) => setRent(e.target.value)} required />
          <Button type="submit" variant="secondary" className="w-full" disabled={submitting}>
            {submitting ? 'Saving…' : 'Save Rental Unit'}
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export default OwnerPortfolio;
