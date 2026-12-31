import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui';
import {
  DEFAULT_MOVE_CHECKLIST,
  submitMoveInSchema,
  tenantMoveService,
  type MoveChecklistItem,
  type MoveLeaseOption,
  type TenancyMoveRecordDto,
} from '@/features/tenant/services/tenantMove.service';

export interface MoveInChecklistProps {
  leases: MoveLeaseOption[];
  existingMoveIn: TenancyMoveRecordDto | null;
  onSubmitted: (record: TenancyMoveRecordDto) => void;
}

export const MoveInChecklist: React.FC<MoveInChecklistProps> = ({
  leases,
  existingMoveIn,
  onSubmitted,
}) => {
  const [agreementId, setAgreementId] = useState(leases[0]?.id ?? '');
  const [moveInDate, setMoveInDate] = useState(leases[0]?.startDate ?? '');
  const selectedAgreementId = agreementId || leases[0]?.id || '';
  const selectedMoveInDate = moveInDate || leases[0]?.startDate || '';
  const [checklistItems, setChecklistItems] = useState<MoveChecklistItem[]>(
    DEFAULT_MOVE_CHECKLIST,
  );
  const [keyHandoverConfirmed, setKeyHandoverConfirmed] = useState(false);
  const [electricityMeterReading, setElectricityMeterReading] = useState('1240');
  const [waterMeterReading, setWaterMeterReading] = useState('310');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!agreementId && leases[0]?.id) {
      setAgreementId(leases[0].id);
      setMoveInDate(leases[0].startDate);
    }
  }, [agreementId, leases]);

  if (existingMoveIn) {
    return (
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900 dark:text-white">
            Move-In Inspection Checklist
          </h3>
          <Badge variant="success">Completed</Badge>
        </div>
        <p className="text-xs text-slate-500">
          Submitted on {existingMoveIn.moveDate} for{' '}
          <strong>{existingMoveIn.propertyTitle}</strong>. Key handover confirmed.
        </p>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
          <div>
            <span className="text-slate-500">Electricity Meter: </span>
            <strong>{existingMoveIn.electricityMeterReading} kWh</strong>
          </div>
          <div>
            <span className="text-slate-500">Water Meter: </span>
            <strong>{existingMoveIn.waterMeterReading} kL</strong>
          </div>
        </div>
        <div className="space-y-1.5">
          {existingMoveIn.checklistItems.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs dark:border-slate-800"
            >
              <span>{item.label}</span>
              <CheckCircle2
                className={`h-4 w-4 ${item.checked ? 'text-[#059669]' : 'text-slate-300'}`}
              />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  const handleToggleItem = (id: string) => {
    setChecklistItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const parsed = submitMoveInSchema.safeParse({
      agreementId: selectedAgreementId,
      moveInDate: selectedMoveInDate,
      keyHandoverConfirmed,
      electricityMeterReading,
      waterMeterReading,
      checklistItems,
      notes,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Please check move-in checklist fields.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    const res = await tenantMoveService.submitMoveIn(parsed.data);
    setSubmitting(false);

    if (!res.success || !res.data) {
      const msg = res.error ?? 'Failed to submit move-in checklist.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    toast.success(res.message ?? 'Move-in checklist submitted.');
    onSubmitted(res.data);
  };

  if (leases.length === 0) {
    return (
      <Card className="p-6 text-xs text-slate-500">
        No active leases eligible for move-in checklist submission.
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <div>
        <h3 className="font-bold text-slate-900 dark:text-white">
          Move-In &amp; Property Condition Checklist
        </h3>
        <p className="text-xs text-slate-500">
          Verify condition items, confirm key handover, and record initial utility meter readings.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Active Tenancy *</span>
            <Select
              aria-label="Move-In Tenancy"
              value={selectedAgreementId}
              onChange={(e) => {
                const nextId = e.target.value;
                setAgreementId(nextId);
                const selected = leases.find((l) => l.id === nextId);
                if (selected) setMoveInDate(selected.startDate);
              }}
            >
              {leases.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.propertyTitle}
                </option>
              ))}
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Move-In Date *</span>
            <Input
              aria-label="Move-In Date"
              type="date"
              value={selectedMoveInDate}
              onChange={(e) => setMoveInDate(e.target.value)}
            />
          </label>
        </div>

        <div className="space-y-2">
          {checklistItems.map((item) => (
            <label
              key={item.id}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800"
            >
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => handleToggleItem(item.id)}
                  className="accent-[#059669]"
                />
                <span>{item.label}</span>
              </span>
              <Badge variant="default">
                {item.category === 'MOVE_IN' ? 'Move-In' : 'Condition'}
              </Badge>
            </label>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Electricity Meter Reading (kWh) *</span>
            <Input
              aria-label="Electricity Meter Reading"
              type="number"
              min="0"
              step="0.01"
              value={electricityMeterReading}
              onChange={(e) => setElectricityMeterReading(e.target.value)}
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Water Meter Reading (kL) *</span>
            <Input
              aria-label="Water Meter Reading"
              type="number"
              min="0"
              step="0.01"
              value={waterMeterReading}
              onChange={(e) => setWaterMeterReading(e.target.value)}
            />
          </label>
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs font-medium text-slate-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-slate-200">
          <input
            aria-label="Key Handover Confirmation"
            type="checkbox"
            checked={keyHandoverConfirmed}
            onChange={(e) => setKeyHandoverConfirmed(e.target.checked)}
            className="accent-[#059669]"
          />
          <KeyRound className="h-4 w-4 text-[#059669]" />
          <span>Confirm physical key &amp; access card handover completed *</span>
        </label>

        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Inspection Notes (Optional)</span>
          <Textarea
            aria-label="Move-In Inspection Notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Record existing fixture notes..."
          />
        </label>

        {validationError && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
          >
            {validationError}
          </p>
        )}

        <div className="flex justify-end">
          <Button type="submit" size="sm" variant="secondary" disabled={submitting}>
            {submitting ? 'Saving Checklist...' : 'Confirm Move-In & Save Readings'}
          </Button>
        </div>
      </form>
    </Card>
  );
};
