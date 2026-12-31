import React, { useEffect, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Input, Modal } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

interface AgentClient {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
}

export const AgentClients: React.FC = () => {
  const [clients, setClients] = useState<AgentClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const loadClients = async (searchValue = search) => {
    setLoading(true);
    setError(null);
    try {
      const query = searchValue.trim() ? `?search=${encodeURIComponent(searchValue.trim())}` : '';
      const result = await backendApiClient.get<AgentClient[]>(`/agent/clients${query}`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load clients');
      }
      setClients(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load clients');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClients();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await backendApiClient.post<AgentClient>('/agent/clients', {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        notes: notes.trim(),
      });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not add client');
      }
      setClients((prev) => [result.data!, ...prev]);
      toast.success('Client added.');
      setName('');
      setPhone('');
      setEmail('');
      setNotes('');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add client');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const result = await backendApiClient.delete(`/agent/clients/${id}`);
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not delete client');
      }
      setClients((prev) => prev.filter((item) => item.id !== id));
      toast.success('Client deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete client');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Relationship Management"
        subtitle="Manage your client list, contact details, and notes."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Client
          </Button>
        }
      />

      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadClients(search);
          }}
          className="flex gap-3"
        >
          <Input
            placeholder="Search clients by name, phone, or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            <Search className="h-4 w-4" /> Search
          </Button>
        </form>
      </Card>

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading clients…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadClients()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={clients as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'name', header: 'Name', sortable: true },
            { key: 'phone', header: 'Phone' },
            { key: 'email', header: 'Email' },
            { key: 'notes', header: 'Notes' },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <Button size="sm" variant="outline" onClick={() => void handleDelete(String(r.id))}>
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              ),
            },
          ]}
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add New Client">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
          <Input placeholder="Full Name *" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input placeholder="Phone *" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <Input type="email" placeholder="Email *" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Save Client</Button>
        </form>
      </Modal>
    </div>
  );
};

export default AgentClients;
