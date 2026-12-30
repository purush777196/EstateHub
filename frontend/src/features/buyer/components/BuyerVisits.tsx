import React, { useState } from 'react';
import { Calendar, Clock, MapPin, RefreshCw, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
  StatusBadge,
} from '@/components/ui';
import { ScheduleVisitForm } from '@/features/buyer/components/ScheduleVisitForm';
import { useBuyerVisits, type VisitFilterTab } from '@/features/buyer/hooks/useBuyerVisits';
import {
  AVAILABLE_VISIT_SLOTS,
  getTodayIsoDate,
  rescheduleVisitFormSchema,
  type BuyerVisitRecord,
  type VisitTimeSlot,
} from '@/features/buyer/services/visits.service';

export const BuyerVisits: React.FC = () => {
  const {
    filteredVisits,
    upcomingCount,
    completedCount,
    activeTab,
    setActiveTab,
    loading,
    error,
    fetchVisits,
    scheduleVisit,
    rescheduleVisit,
    cancelVisit,
    isEligibleToCancel,
    isEligibleToReschedule,
  } = useBuyerVisits();

  const [rescheduleTarget, setRescheduleTarget] = useState<BuyerVisitRecord | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newSlot, setNewSlot] = useState<VisitTimeSlot>('11:00 AM');
  const [rescheduleNotes, setRescheduleNotes] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const openRescheduleModal = (visit: BuyerVisitRecord) => {
    setRescheduleTarget(visit);
    setNewDate(visit.scheduledDate >= getTodayIsoDate() ? visit.scheduledDate : getTodayIsoDate());
    setNewSlot(
      (AVAILABLE_VISIT_SLOTS.includes(visit.timeSlot as VisitTimeSlot)
        ? visit.timeSlot
        : '11:00 AM') as VisitTimeSlot,
    );
    setRescheduleNotes('');
    setRescheduleError(null);
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;

    const parsed = rescheduleVisitFormSchema.safeParse({
      scheduledDate: newDate,
      timeSlot: newSlot,
      notes: rescheduleNotes.trim() || undefined,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid reschedule details.';
      setRescheduleError(msg);
      toast.error(msg);
      return;
    }

    const ok = await rescheduleVisit(rescheduleTarget.id, parsed.data);
    if (ok) {
      setRescheduleTarget(null);
    }
  };

  const tabs: { key: VisitFilterTab; label: string }[] = [
    { key: 'ALL', label: `All Visits (${upcomingCount + completedCount})` },
    { key: 'UPCOMING', label: `Upcoming (${upcomingCount})` },
    { key: 'COMPLETED', label: `Completed & History (${completedCount})` },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Property Visits & Calendar"
        subtitle="Schedule property tours, request rescheduling, and track confirmation status."
        actions={
          <div className="flex flex-wrap gap-2">
            <Badge variant="info" >
              <span data-testid="upcoming-visits-count">{upcomingCount} Upcoming</span>
            </Badge>
            <Badge variant="default">
              <span data-testid="completed-visits-count">{completedCount} History</span>
            </Badge>
          </div>
        }
      />

      <Card className="space-y-3">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Schedule a Property Visit
        </h3>
        <ScheduleVisitForm onSubmitVisit={scheduleVisit} />
      </Card>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter visits">
        {tabs.map((tab) => (
          <Button
            key={tab.key}
            type="button"
            size="sm"
            role="tab"
            aria-selected={activeTab === tab.key}
            variant={activeTab === tab.key ? 'secondary' : 'outline'}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3" aria-label="Loading visits">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : error ? (
        <ErrorState
          title="Visits Unavailable"
          message={error}
          onRetry={() => void fetchVisits()}
        />
      ) : filteredVisits.length === 0 ? (
        <EmptyState
          title="No visits found"
          description="Schedule a property visit above or switch tabs to view upcoming and past tours."
        />
      ) : (
        <div className="space-y-3">
          {filteredVisits.map((visit) => {
            const canReschedule = isEligibleToReschedule(visit.status);
            const canCancel = isEligibleToCancel(visit.status);
            return (
              <Card
                key={visit.id}
                className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {visit.propertyTitle}
                    </h4>
                    <StatusBadge status={visit.status} />
                    <Badge variant="gold">
                      {visit.visitType === 'VIRTUAL' ? 'Virtual Tour' : 'In-Person'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                      {visit.propertyCity || 'City N/A'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[#059669]" />
                      {visit.scheduledDate}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#059669]" />
                      {visit.timeSlot}
                    </span>
                    <span>Host: {visit.hostName}</span>
                  </div>

                  {visit.original && <p className="text-sm">Original visit · {visit.original.scheduledDate} at {visit.original.timeSlot}</p>}
                  {visit.sellerDecision === 'RESCHEDULE_REJECTED' && <p>Rescheduling declined. Your original visit is unchanged.</p>}
                  {visit.sellerDecision === 'RESCHEDULE_APPROVED' && <p>Rescheduling approved.</p>}
                  {visit.sellerDecision === 'REJECTED' && <p>Visit request declined.</p>}
                  {(visit.status === 'REQUESTED' || visit.status === 'RESCHEDULED') && (
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      Awaiting seller or agent confirmation
                    </p>
                  )}
                  {visit.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Note: {visit.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canReschedule && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openRescheduleModal(visit)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Reschedule
                    </Button>
                  )}
                  {canCancel && (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={() => void cancelVisit(visit.id)}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Cancel Visit
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title={`Reschedule Visit: ${rescheduleTarget?.propertyTitle ?? ''}`}
      >
        <form onSubmit={(e) => void handleRescheduleSubmit(e)} className="space-y-3" noValidate>
          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>New Visit Date</span>
            <Input
              type="date"
              aria-label="New Visit Date"
              min={getTodayIsoDate()}
              value={newDate}
              onChange={(e) => {
                setRescheduleError(null);
                setNewDate(e.target.value);
              }}
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>New Time Slot</span>
            <Select
              aria-label="New Time Slot"
              value={newSlot}
              onChange={(e) => {
                setRescheduleError(null);
                setNewSlot(e.target.value as VisitTimeSlot);
              }}
            >
              {AVAILABLE_VISIT_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </Select>
          </label>

          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Reason / Notes (Optional)</span>
            <Input
              aria-label="Reschedule Notes"
              placeholder="Preferred alternate time notes..."
              value={rescheduleNotes}
              onChange={(e) => setRescheduleNotes(e.target.value)}
            />
          </label>

          {rescheduleError && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            >
              {rescheduleError}
            </p>
          )}

          <Button type="submit" variant="secondary" className="w-full">
            Confirm Reschedule Request
          </Button>
        </form>
      </Modal>
    </div>
  );
};
