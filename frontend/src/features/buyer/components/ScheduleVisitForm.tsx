import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Select } from '@/components/ui';
import {
  AVAILABLE_VISIT_SLOTS,
  getTodayIsoDate,
  scheduleVisitFormSchema,
  visitsService,
  type BuyerVisitRecord,
  type ScheduleVisitInput,
  type VisitTimeSlot,
} from '@/features/buyer/services/visits.service';
import { usePropertyStore } from '@/store/propertyStore';

function getTomorrowIsoDate(): string {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}

export interface ScheduleVisitFormProps {
  propertyId?: string;
  onSubmitVisit?: (input: ScheduleVisitInput) => Promise<BuyerVisitRecord | null>;
  onScheduled?: (visit: BuyerVisitRecord) => void;
}

export const ScheduleVisitForm: React.FC<ScheduleVisitFormProps> = ({
  propertyId: fixedPropertyId,
  onSubmitVisit,
  onScheduled,
}) => {
  const properties = usePropertyStore((s) => s.properties);
  const [selectedPropertyId, setSelectedPropertyId] = useState(
    fixedPropertyId ?? properties[0]?.id ?? '',
  );
  const [scheduledDate, setScheduledDate] = useState(getTomorrowIsoDate);
  const [timeSlot, setTimeSlot] = useState<VisitTimeSlot>('11:00 AM');
  const [visitType, setVisitType] = useState<'IN_PERSON' | 'VIRTUAL'>('IN_PERSON');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (fixedPropertyId) {
      setSelectedPropertyId(fixedPropertyId);
    }
  }, [fixedPropertyId]);

  const activePropertyId = fixedPropertyId ?? selectedPropertyId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate: ScheduleVisitInput = {
      propertyId: activePropertyId,
      scheduledDate,
      timeSlot,
      visitType,
      notes: notes.trim() || undefined,
    };

    const parsed = scheduleVisitFormSchema.safeParse(candidate);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Please check your visit details.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setValidationError(null);
    setSubmitting(true);

    if (onSubmitVisit) {
      const created = await onSubmitVisit(parsed.data);
      setSubmitting(false);
      if (created) {
        setNotes('');
        onScheduled?.(created);
      }
      return;
    }

    const res = await visitsService.scheduleVisit(parsed.data);
    setSubmitting(false);

    if (res.success && res.data) {
      toast.success(
        res.message || 'Visit request submitted. Awaiting seller or agent confirmation.',
      );
      setNotes('');
      onScheduled?.(res.data);
    } else {
      const errMsg = res.error || 'Failed to schedule property visit.';
      setValidationError(errMsg);
      toast.error(errMsg);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
      {!fixedPropertyId && (
        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Property</span>
          <Select
            aria-label="Visit Property"
            value={selectedPropertyId}
            disabled={submitting}
            onChange={(e) => {
              setValidationError(null);
              setSelectedPropertyId(e.target.value);
            }}
          >
            {properties.slice(0, 20).map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.title}
              </option>
            ))}
          </Select>
        </label>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Visit Date</span>
          <Input
            type="date"
            aria-label="Visit Date"
            min={getTodayIsoDate()}
            value={scheduledDate}
            disabled={submitting}
            onChange={(e) => {
              setValidationError(null);
              setScheduledDate(e.target.value);
            }}
          />
        </label>

        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Available Time Slot</span>
          <Select
            aria-label="Available Time Slot"
            value={timeSlot}
            disabled={submitting}
            onChange={(e) => {
              setValidationError(null);
              setTimeSlot(e.target.value as VisitTimeSlot);
            }}
          >
            {AVAILABLE_VISIT_SLOTS.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Visit Type</span>
        <Select
          aria-label="Visit Type"
          value={visitType}
          disabled={submitting}
          onChange={(e) => {
            setValidationError(null);
            setVisitType(e.target.value as 'IN_PERSON' | 'VIRTUAL');
          }}
        >
          <option value="IN_PERSON">In-Person Visit</option>
          <option value="VIRTUAL">Virtual Tour</option>
        </Select>
      </label>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Notes (Optional)</span>
        <Input
          aria-label="Visit Notes"
          placeholder="Any specific walkthrough requests..."
          value={notes}
          disabled={submitting}
          onChange={(e) => {
            setValidationError(null);
            setNotes(e.target.value);
          }}
        />
      </label>

      {validationError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {validationError}
        </p>
      )}

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Visit requests require seller or assigned agent confirmation.
      </p>

      <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
        <Calendar className="h-4 w-4" /> {submitting ? 'Scheduling...' : 'Schedule Visit'}
      </Button>
    </form>
  );
};
