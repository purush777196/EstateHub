import React, { useEffect, useState } from 'react';
import { Pencil, Search } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

type EnquiryStatus = 'NEW' | 'CONTACTED' | 'RESOLVED';

interface BuilderEnquiry {
  id: string;
  projectName?: string;
  customerName: string;
  customerContact: string;
  message: string;
  status: EnquiryStatus;
  followUpDate?: string;
  notes?: string;
}

export const BuilderEnquiries: React.FC = () => {
  const [enquiries, setEnquiries] = useState<BuilderEnquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const [editing, setEditing] = useState<BuilderEnquiry | null>(null);
  const [editStatus, setEditStatus] = useState<EnquiryStatus>('NEW');
  const [followUpDate, setFollowUpDate] = useState('');
  const [notes, setNotes] = useState('');

  const loadEnquiries = async (searchValue = search, statusValue = status) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (searchValue.trim()) params.set('search', searchValue.trim());
      if (statusValue) params.set('status', statusValue);
      const query = params.toString() ? `?${params.toString()}` : '';
      const result = await backendApiClient.get<BuilderEnquiry[]>(`/builder/enquiries${query}`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load enquiries');
      }
      setEnquiries(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load enquiries');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEnquiries();
  }, []);

  const openEdit = (enquiry: BuilderEnquiry) => {
    setEditing(enquiry);
    setEditStatus(enquiry.status);
    setFollowUpDate(enquiry.followUpDate ?? '');
    setNotes(enquiry.notes ?? '');
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      const result = await backendApiClient.patch<BuilderEnquiry>(`/builder/enquiries/${editing.id}`, {
        status: editStatus,
        ...(followUpDate ? { followUpDate } : {}),
        notes: notes.trim(),
      });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not update enquiry');
      }
      setEnquiries((prev) => prev.map((item) => (item.id === editing.id ? result.data! : item)));
      toast.success('Enquiry updated.');
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update enquiry');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project Enquiries & Follow-ups"
        subtitle="Track customer enquiries, update status, and schedule follow-ups."
      />

      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadEnquiries(search, status);
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <Input
            placeholder="Search customer, project, or message"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="NEW">New</option>
            <option value="CONTACTED">Contacted</option>
            <option value="RESOLVED">Resolved</option>
          </Select>
          <Button type="submit" variant="secondary">
            <Search className="h-4 w-4" /> Filter
          </Button>
        </form>
      </Card>

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading enquiries…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadEnquiries()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={enquiries as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'customerName', header: 'Customer', sortable: true },
            { key: 'customerContact', header: 'Contact' },
            { key: 'projectName', header: 'Project' },
            { key: 'message', header: 'Message' },
            { key: 'followUpDate', header: 'Follow-up' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <Button size="sm" variant="outline" onClick={() => openEdit(r as unknown as BuilderEnquiry)}>
                  <Pencil className="h-3.5 w-3.5" /> Update
                </Button>
              ),
            },
          ]}
        />
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Update Enquiry Follow-up">
        <form onSubmit={(e) => void handleUpdate(e)} className="space-y-3">
          <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value as EnquiryStatus)}>
            <option value="NEW">New</option>
            <option value="CONTACTED">Contacted</option>
            <option value="RESOLVED">Resolved</option>
          </Select>
          <Input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
          <Input placeholder="Follow-up notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Save Follow-up</Button>
        </form>
      </Modal>
    </div>
  );
};

export default BuilderEnquiries;
