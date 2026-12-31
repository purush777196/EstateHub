import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

interface AgentLead {
  id: string;
  name: string;
  phone: string;
  email: string;
  source: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  notes: string;
}

export const AgentLeads: React.FC = () => {
  const [leads, setLeads] = useState<AgentLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [source, setSource] = useState('WEBSITE');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');

  const loadLeads = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<AgentLead[]>('/agent/leads');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load leads');
      }
      setLeads(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load leads');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLeads();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await backendApiClient.post<AgentLead>('/agent/leads', {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        source,
        priority,
        notes: '',
      });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not create lead');
      }
      setLeads((prev) => [result.data!, ...prev]);
      toast.success('Lead added.');
      setName('');
      setPhone('');
      setEmail('');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create lead');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const result = await backendApiClient.delete(`/agent/leads/${id}`);
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not delete lead');
      }
      setLeads((prev) => prev.filter((item) => item.id !== id));
      toast.success('Lead deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete lead');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lead Management"
        subtitle="Create, view, prioritize, and manage your client leads."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Lead
          </Button>
        }
      />

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading leads…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadLeads()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={leads as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'name', header: 'Name', sortable: true },
            { key: 'phone', header: 'Phone' },
            { key: 'email', header: 'Email' },
            { key: 'source', header: 'Source' },
            {
              key: 'priority',
              header: 'Priority',
              render: (r) => (
                <Badge variant={r.priority === 'HIGH' ? 'danger' : r.priority === 'MEDIUM' ? 'warning' : 'default'}>
                  {String(r.priority)}
                </Badge>
              ),
            },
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add New Lead">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
          <Input placeholder="Full Name *" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input placeholder="Phone *" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <Input type="email" placeholder="Email *" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Select value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="WEBSITE">Website</option>
            <option value="REFERRAL">Referral</option>
            <option value="WALK_IN">Walk-in</option>
            <option value="SOCIAL_MEDIA">Social Media</option>
            <option value="PORTAL">Portal</option>
            <option value="OTHER">Other</option>
          </Select>
          <Select value={priority} onChange={(e) => setPriority(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')}>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </Select>
          <Button type="submit" variant="secondary" className="w-full">Save Lead</Button>
        </form>
      </Modal>
    </div>
  );
};

export default AgentLeads;
