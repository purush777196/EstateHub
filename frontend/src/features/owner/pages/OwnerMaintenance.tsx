import React, { useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Input, Modal, StatusBadge } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

interface MaintenanceItem {
  id: string;
  title: string;
  propertyTitle: string;
  status: string;
  assignedTo: string | null;
  contactPhone: string | null;
}

export const OwnerMaintenance: React.FC = () => {
  const [items, setItems] = useState<MaintenanceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignedTo, setAssignedTo] = useState('');

  const loadMaintenance = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<MaintenanceItem[]>('/owner/maintenance');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load maintenance requests');
      }
      setItems(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load maintenance requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMaintenance();
  }, []);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningId || assignedTo.trim().length < 2) return;
    try {
      const result = await backendApiClient.patch(`/owner/maintenance/${assigningId}/assign`, {
        assignedTo: assignedTo.trim(),
      });
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not assign personnel');
      }
      toast.success('Maintenance request assigned.');
      setAssigningId(null);
      setAssignedTo('');
      await loadMaintenance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not assign personnel');
    }
  };

  const updateStatus = async (id: string, status: string) => {
    try {
      const result = await backendApiClient.patch(`/owner/maintenance/${id}/status`, { status });
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not update status');
      }
      toast.success(`Status updated to ${status}`);
      await loadMaintenance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update status');
    }
  };

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading maintenance requests…</p>;
  }

  if (error) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error}</p>
        <Button variant="outline" onClick={() => void loadMaintenance()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance Assignment & Tracking"
        subtitle="Assign maintenance personnel and track validated status transitions."
      />
      <DataTable
        data={items as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Issue', sortable: true },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'assignedTo', header: 'Assigned To', render: (r) => String(r.assignedTo ?? 'Unassigned') },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => {
              const status = String(r.status);
              const id = String(r.id);
              return (
                <div className="flex flex-wrap gap-2">
                  {(status === 'OPEN' || status === 'ASSIGNED') && (
                    <Button size="sm" variant="outline" onClick={() => setAssigningId(id)}>
                      <UserCheck className="h-3.5 w-3.5" /> Assign
                    </Button>
                  )}
                  {status === 'ASSIGNED' && (
                    <Button size="sm" variant="secondary" onClick={() => void updateStatus(id, 'IN_PROGRESS')}>
                      Start Work
                    </Button>
                  )}
                  {(status === 'ASSIGNED' || status === 'IN_PROGRESS') && (
                    <Button size="sm" variant="secondary" onClick={() => void updateStatus(id, 'RESOLVED')}>
                      Mark Resolved
                    </Button>
                  )}
                </div>
              );
            },
          },
        ]}
      />
      <Modal open={Boolean(assigningId)} onClose={() => setAssigningId(null)} title="Assign Maintenance Personnel">
        <form onSubmit={(e) => void handleAssign(e)} className="space-y-3">
          <Input
            placeholder="Personnel name *"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            required
          />
          <Button type="submit" variant="secondary" className="w-full">Confirm Assignment</Button>
        </form>
      </Modal>
    </div>
  );
};

export default OwnerMaintenance;
