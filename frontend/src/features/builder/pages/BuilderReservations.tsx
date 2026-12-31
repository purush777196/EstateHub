import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Badge, Button, Card, Input, Modal } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface ReservationItem {
  id: string;
  unitId: string;
  unitNumber: string;
  clientName: string;
  clientContact: string;
  bookingDate: string;
  bookingAmount: number;
  status: 'ACTIVE' | 'CANCELLED';
}

export const BuilderReservations: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [unitId, setUnitId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingAmount, setBookingAmount] = useState('500000');

  const loadReservations = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<ReservationItem[]>(
        `/builder/projects/${projectId}/reservations`,
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load reservations');
      }
      setReservations(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load reservations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReservations();
  }, [projectId]);

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await backendApiClient.post<ReservationItem>(
        `/builder/projects/${projectId}/reservations`,
        {
          unitId: unitId.trim(),
          clientName: clientName.trim(),
          clientContact: clientContact.trim(),
          bookingDate,
          bookingAmount: Number(bookingAmount),
        },
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not reserve unit');
      }
      setReservations((prev) => [result.data!, ...prev]);
      toast.success('Unit reserved.');
      setUnitId('');
      setClientName('');
      setClientContact('');
      setBookingDate('');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reserve unit');
    }
  };

  const handleCancel = async (reservationId: string) => {
    try {
      const result = await backendApiClient.patch<ReservationItem>(
        `/builder/projects/${projectId}/reservations/${reservationId}/cancel`,
        {},
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not cancel reservation');
      }
      setReservations((prev) => prev.map((r) => (r.id === reservationId ? result.data! : r)));
      toast.success('Reservation cancelled. Unit is now available.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel reservation');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unit Reservations & Bookings"
        subtitle="Reserve available apartment units and manage booking cancellations."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Reserve Unit
          </Button>
        }
      />

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading reservations…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadReservations()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={reservations as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'unitNumber', header: 'Unit #' },
            { key: 'clientName', header: 'Client', sortable: true },
            { key: 'bookingDate', header: 'Booking Date' },
            { key: 'bookingAmount', header: 'Booking Amount', render: (r) => formatINR(Number(r.bookingAmount)) },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <Badge variant={r.status === 'ACTIVE' ? 'success' : 'danger'}>
                  {String(r.status)}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) =>
                r.status === 'ACTIVE' ? (
                  <Button size="sm" variant="outline" onClick={() => void handleCancel(String(r.id))}>
                    <X className="h-3.5 w-3.5" /> Cancel
                  </Button>
                ) : (
                  <span className="text-xs text-slate-400">Cancelled</span>
                ),
            },
          ]}
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Reserve Apartment Unit">
        <form onSubmit={(e) => void handleReserve(e)} className="space-y-3">
          <Input placeholder="Unit ID (UUID) *" value={unitId} onChange={(e) => setUnitId(e.target.value)} required />
          <Input placeholder="Client Name *" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
          <Input placeholder="Client Contact" value={clientContact} onChange={(e) => setClientContact(e.target.value)} />
          <Input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} required />
          <Input type="number" placeholder="Booking Amount (INR) *" value={bookingAmount} onChange={(e) => setBookingAmount(e.target.value)} required />
          <Button type="submit" variant="secondary" className="w-full">Confirm Reservation</Button>
        </form>
      </Modal>
    </div>
  );
};

export default BuilderReservations;
