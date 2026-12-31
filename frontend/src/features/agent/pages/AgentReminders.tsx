import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Badge, Button, Card, Input, Modal } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

interface AgentReminder {
  id: string;
  clientName: string;
  title: string;
  date: string;
  time: string;
  notes: string;
  completed: boolean;
  isOverdue: boolean;
}

interface RemindersResponse {
  overdue: AgentReminder[];
  upcoming: AgentReminder[];
  completed: AgentReminder[];
}

export const AgentReminders: React.FC = () => {
  const [data, setData] = useState<RemindersResponse>({ overdue: [], upcoming: [], completed: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [clientName, setClientName] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('11:00');
  const [notes, setNotes] = useState('');

  const loadReminders = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<RemindersResponse>('/agent/reminders');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load reminders');
      }
      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reminders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReminders();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await backendApiClient.post('/agent/reminders', {
        clientName: clientName.trim(),
        title: title.trim(),
        date,
        time,
        notes: notes.trim(),
      });
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not create reminder');
      }
      toast.success('Follow-up reminder created.');
      setClientName('');
      setTitle('');
      setDate('');
      setNotes('');
      setModalOpen(false);
      await loadReminders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create reminder');
    }
  };

  const handleComplete = async (id: string) => {
    try {
      const result = await backendApiClient.patch(`/agent/reminders/${id}/complete`, {});
      if (!result.success) throw new Error(result.error || 'Could not complete reminder');
      toast.success('Reminder marked completed.');
      await loadReminders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not complete reminder');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const result = await backendApiClient.delete(`/agent/reminders/${id}`);
      if (!result.success) throw new Error(result.error || 'Could not delete reminder');
      toast.success('Reminder deleted.');
      await loadReminders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete reminder');
    }
  };

  const pending = [...data.overdue, ...data.upcoming];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Follow-up Reminders"
        subtitle="Track overdue, upcoming, and completed client follow-ups."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Reminder
          </Button>
        }
      />

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading reminders…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadReminders()}>Try again</Button>
        </Card>
      ) : (
        <>
          <div className="space-y-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Pending Follow-ups ({pending.length}, {data.overdue.length} overdue)
            </h2>
            <DataTable
              data={pending as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'title', header: 'Reminder', sortable: true },
                { key: 'clientName', header: 'Client' },
                { key: 'date', header: 'Date', sortable: true },
                { key: 'time', header: 'Time' },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => (
                    <Badge variant={(r as unknown as AgentReminder).isOverdue ? 'danger' : 'warning'}>
                      {(r as unknown as AgentReminder).isOverdue ? 'OVERDUE' : 'UPCOMING'}
                    </Badge>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  render: (r) => (
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => void handleComplete(String(r.id))}>
                        <Check className="h-3.5 w-3.5" /> Complete
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void handleDelete(String(r.id))}>
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-800">Completed ({data.completed.length})</h2>
            <DataTable
              data={data.completed as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'title', header: 'Reminder' },
                { key: 'clientName', header: 'Client' },
                { key: 'date', header: 'Date' },
                { key: 'time', header: 'Time' },
                {
                  key: 'actions',
                  header: 'Actions',
                  render: (r) => (
                    <Button size="sm" variant="outline" onClick={() => void handleDelete(String(r.id))}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Follow-up Reminder">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
          <Input placeholder="Client Name *" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
          <Input placeholder="Reminder Title *" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
          <Input placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Save Reminder</Button>
        </form>
      </Modal>
    </div>
  );
};

export default AgentReminders;
