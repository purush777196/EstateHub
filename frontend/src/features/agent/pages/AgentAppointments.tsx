import React, { useEffect, useState } from 'react';
import { Calendar, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Badge, Button, Card, Input, Modal } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

interface AgentAppointment {
  id: string;
  clientName: string;
  propertyTitle: string;
  date: string;
  time: string;
  notes: string;
  status: 'SCHEDULED' | 'CANCELLED';
}

interface AppointmentsResponse {
  upcoming: AgentAppointment[];
  past: AgentAppointment[];
}

export const AgentAppointments: React.FC = () => {
  const [data, setData] = useState<AppointmentsResponse>({ upcoming: [], past: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [clientName, setClientName] = useState('');
  const [propertyTitle, setPropertyTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('10:00');
  const [notes, setNotes] = useState('');

  const loadAppointments = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<AppointmentsResponse>('/agent/appointments');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load appointments');
      }
      setData(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load appointments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAppointments();
  }, []);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await backendApiClient.post<AgentAppointment>('/agent/appointments', {
        clientName: clientName.trim(),
        propertyTitle: propertyTitle.trim(),
        date,
        time,
        notes: notes.trim(),
      });
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not schedule appointment');
      }
      toast.success('Appointment scheduled.');
      setClientName('');
      setPropertyTitle('');
      setDate('');
      setNotes('');
      setModalOpen(false);
      await loadAppointments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not schedule appointment');
    }
  };

  const handleCancel = async (id: string) => {
    try {
      const result = await backendApiClient.patch(`/agent/appointments/${id}/cancel`, {});
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not cancel appointment');
      }
      toast.success('Appointment cancelled.');
      await loadAppointments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel appointment');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appointment & Site Visit Calendar"
        subtitle="Schedule and manage upcoming and past client property visits."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Schedule Visit
          </Button>
        }
      />

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading appointments…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadAppointments()}>Try again</Button>
        </Card>
      ) : (
        <>
          <div className="space-y-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
              <Calendar className="h-4 w-4" /> Upcoming Appointments ({data.upcoming.length})
            </h2>
            <DataTable
              data={data.upcoming as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'clientName', header: 'Client', sortable: true },
                { key: 'propertyTitle', header: 'Property' },
                { key: 'date', header: 'Date', sortable: true },
                { key: 'time', header: 'Time' },
                { key: 'notes', header: 'Notes' },
                {
                  key: 'actions',
                  header: 'Actions',
                  render: (r) => (
                    <Button size="sm" variant="outline" onClick={() => void handleCancel(String(r.id))}>
                      <X className="h-3.5 w-3.5" /> Cancel
                    </Button>
                  ),
                },
              ]}
            />
          </div>

          <div className="space-y-2">
            <h2 className="text-base font-semibold text-slate-800">Past & Cancelled ({data.past.length})</h2>
            <DataTable
              data={data.past as unknown as Record<string, unknown>[]}
              columns={[
                { key: 'clientName', header: 'Client' },
                { key: 'propertyTitle', header: 'Property' },
                { key: 'date', header: 'Date' },
                { key: 'time', header: 'Time' },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => (
                    <Badge variant={r.status === 'CANCELLED' ? 'danger' : 'default'}>
                      {String(r.status)}
                    </Badge>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Appointment / Visit">
        <form onSubmit={(e) => void handleSchedule(e)} className="space-y-3">
          <Input placeholder="Client Name *" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
          <Input placeholder="Property Name *" value={propertyTitle} onChange={(e) => setPropertyTitle(e.target.value)} required />
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
          <Input placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Save Appointment</Button>
        </form>
      </Modal>
    </div>
  );
};

export default AgentAppointments;
