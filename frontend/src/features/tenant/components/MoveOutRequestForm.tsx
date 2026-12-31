import React, { useEffect, useState } from 'react';
import { Calendar, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui';
import {
  submitMoveOutSchema,
  tenantMoveService,
  type MoveLeaseOption,
  type TenancyMoveRecordDto,
} from '@/features/tenant/services/tenantMove.service';

export interface MoveOutRequestFormProps {
  leases: MoveLeaseOption[];
  activeMoveOut: TenancyMoveRecordDto | null;
  onSubmitted: (record: TenancyMoveRecordDto) => void;
}

function getDefaultMoveOutDate(): string {
  return new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
}

export const MoveOutRequestForm: React.FC<MoveOutRequestFormProps> = ({
  leases,
  activeMoveOut,
  onSubmitted,
}) => {
  const [agreementId, setAgreementId] = useState(leases[0]?.id ?? '');
  const selectedAgreementId = agreementId || leases[0]?.id || '';
  const [preferredMoveOutDate, setPreferredMoveOutDate] = useState(
    getDefaultMoveOutDate,
  );
  const [reason, setReason] = useState('');
  const [electricityMeterReading, setElectricityMeterReading] = useState('');
  const [waterMeterReading, setWaterMeterReading] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!agreementId && leases[0]?.id) {
      setAgreementId(leases[0].id);
    }
  }, [agreementId, leases]);

  if (activeMoveOut) {
    return (
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900 dark:text-white">
            Active Move-Out Request
          </h3>
          <Badge variant="warning">
            {activeMoveOut.status.replace(/_/g, ' ')}
          </Badge>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Preferred move-out date: <strong>{activeMoveOut.moveDate}</strong>
        </p>
        <p className="text-xs text-slate-500">
          Reason: {activeMoveOut.reason}
        </p>
        <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
          Inspection Status: <strong>{activeMoveOut.inspectionStatus}</strong> • Owner Confirmation:{' '}
          <strong>
            {activeMoveOut.ownerConfirmed ? 'Confirmed' : 'Pending Owner Confirmation'}
          </strong>
        </div>
      </Card>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const parsed = submitMoveOutSchema.safeParse({
      agreementId: selectedAgreementId,
      preferredMoveOutDate,
      reason,
      electricityMeterReading: electricityMeterReading
        ? Number(electricityMeterReading)
        : undefined,
      waterMeterReading: waterMeterReading
        ? Number(waterMeterReading)
        : undefined,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Please check move-out fields.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    const res = await tenantMoveService.submitMoveOut(parsed.data);
    setSubmitting(false);

    if (!res.success || !res.data) {
      const msg = res.error ?? 'Failed to submit move-out request.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    toast.success(
      res.message ?? 'Move-out request submitted; pending owner confirmation.',
    );
    setReason('');
    onSubmitted(res.data);
  };

  if (leases.length === 0) {
    return (
      <Card className="p-6 text-xs text-slate-500">
        No active tenancies eligible for move-out request submission.
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <div>
        <h3 className="font-bold text-slate-900 dark:text-white">
          Move-Out Request Submission
        </h3>
        <p className="text-xs text-slate-500">
          Move-out requires owner inspection &amp; confirmation before final security deposit settlement.
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Tenancy Agreement *</span>
            <Select
              aria-label="Move-Out Tenancy"
              value={selectedAgreementId}
              onChange={(e) => setAgreementId(e.target.value)}
            >
              {leases.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.propertyTitle}
                </option>
              ))}
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Preferred Move-Out Date *</span>
            <Input
              aria-label="Preferred Move-Out Date"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={preferredMoveOutDate}
              onChange={(e) => setPreferredMoveOutDate(e.target.value)}
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Move-Out Reason *</span>
          <Textarea
            aria-label="Move-Out Reason"
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Share notice details or relocation reason..."
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Closing Electricity Reading (Optional)</span>
            <Input
              aria-label="Closing Electricity Reading"
              type="number"
              min="0"
              value={electricityMeterReading}
              onChange={(e) => setElectricityMeterReading(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Closing Water Reading (Optional)</span>
            <Input
              aria-label="Closing Water Reading"
              type="number"
              min="0"
              value={waterMeterReading}
              onChange={(e) => setWaterMeterReading(e.target.value)}
            />
          </label>
        </div>

        {validationError && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
          >
            {validationError}
          </p>
        )}

        <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" /> Owner confirmation required
          </span>
          <Button type="submit" size="sm" variant="outline" disabled={submitting}>
            <LogOut className="h-3.5 w-3.5" />
            {submitting ? 'Submitting...' : 'Submit Move-Out Request'}
          </Button>
        </div>
      </form>
    </Card>
  );
};
