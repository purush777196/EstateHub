import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Select, Textarea } from '@/components/ui';
import {
  calculateExpectedRenewalWindow,
  createLeaseRenewalFormSchema,
  getLeaseExpiryCountdown,
  leaseRenewalService,
  type CreateLeaseRenewalFormValues,
  type LeaseRenewalDto,
} from '@/features/tenant/services/leaseRenewal.service';
import type { RentalAgreement } from '@/types';
import { formatINR } from '@/utils';

export interface LeaseRenewalFormProps {
  agreement: RentalAgreement;
  onSubmitted: (renewal: LeaseRenewalDto) => void;
  onCancel?: () => void;
}

export const LeaseRenewalForm: React.FC<LeaseRenewalFormProps> = ({
  agreement,
  onSubmitted,
  onCancel,
}) => {
  const initialWindow = useMemo(
    () => calculateExpectedRenewalWindow(agreement.endDate, 11),
    [agreement.endDate],
  );
  const countdown = useMemo(
    () => getLeaseExpiryCountdown(agreement.endDate, agreement.status),
    [agreement.endDate, agreement.status],
  );

  const [proposedDurationMonths, setProposedDurationMonths] = useState('11');
  const [proposedStartDate, setProposedStartDate] = useState(
    initialWindow.proposedStartDate,
  );
  const [message, setMessage] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<CreateLeaseRenewalFormValues | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const expectedWindow = useMemo(() => {
    const months = Number(proposedDurationMonths);
    if (!Number.isFinite(months) || months < 1) {
      return {
        proposedStartDate,
        proposedEndDate: initialWindow.proposedEndDate,
      };
    }
    return calculateExpectedRenewalWindow(
      agreement.endDate,
      Math.trunc(months),
      proposedStartDate,
    );
  }, [agreement.endDate, initialWindow.proposedEndDate, proposedDurationMonths, proposedStartDate]);

  const handleReviewClick = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const parsed = createLeaseRenewalFormSchema.safeParse({
      agreementId: agreement.id,
      proposedDurationMonths,
      proposedStartDate,
      message,
    });

    if (!parsed.success) {
      const msg =
        parsed.error.issues[0]?.message ?? 'Please check renewal fields.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    if (parsed.data.proposedStartDate < agreement.endDate) {
      const msg =
        'Proposed renewal start date cannot precede current lease expiry.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setPendingConfirmation(parsed.data);
  };

  const handleConfirmSubmit = async () => {
    if (!pendingConfirmation) return;
    setSubmitting(true);

    const res = await leaseRenewalService.submitRenewal(pendingConfirmation);
    setSubmitting(false);

    if (!res.success || !res.data) {
      const errMsg = res.error ?? 'Failed to submit lease renewal request.';
      setValidationError(errMsg);
      setPendingConfirmation(null);
      toast.error(errMsg);
      return;
    }

    toast.success(
      res.message ?? 'Lease renewal request sent to the property owner.',
    );
    setPendingConfirmation(null);
    onSubmitted(res.data);
  };

  if (pendingConfirmation) {
    return (
      <div
        role="region"
        aria-label="Lease renewal confirmation dialog"
        className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30"
      >
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
          <div className="space-y-1 text-xs">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Confirm Lease Renewal Request
            </h4>
            <p className="text-slate-600 dark:text-slate-300">
              Your existing lease remains active and unchanged until owner{' '}
              <strong>{agreement.ownerName}</strong> approves this renewal request.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 rounded-lg bg-white p-3 text-xs dark:bg-slate-900/80">
          <div>
            <span className="text-slate-500">Property: </span>
            <strong>{agreement.propertyTitle}</strong>
          </div>
          <div>
            <span className="text-slate-500">Proposed Duration: </span>
            <strong>{pendingConfirmation.proposedDurationMonths} months</strong>
          </div>
          <div>
            <span className="text-slate-500">Expected Start: </span>
            <strong>{expectedWindow.proposedStartDate}</strong>
          </div>
          <div>
            <span className="text-slate-500">Expected End: </span>
            <strong>{expectedWindow.proposedEndDate}</strong>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={submitting}
            onClick={() => setPendingConfirmation(null)}
          >
            Back to Edit
          </Button>
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={submitting}
            onClick={() => void handleConfirmSubmit()}
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? 'Sending...' : 'Confirm & Send Renewal Request'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleReviewClick} className="space-y-4" noValidate>
      <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
        <p className="font-bold text-slate-900 dark:text-white">
          {agreement.propertyTitle}
        </p>
        <p className="text-slate-500">
          Owner: {agreement.ownerName} • Rent:{' '}
          <strong className="text-[#059669]">
            {formatINR(agreement.monthlyRent, 'RENT')}
          </strong>
        </p>
        <p className="mt-1 inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
          <Calendar className="h-3.5 w-3.5" />
          Current term ends {agreement.endDate} ({countdown.label})
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Proposed Renewal Duration (Months) *</span>
          <Select
            aria-label="Proposed Renewal Duration"
            value={proposedDurationMonths}
            onChange={(e) => setProposedDurationMonths(e.target.value)}
          >
            <option value="6">6 Months</option>
            <option value="11">11 Months</option>
            <option value="12">12 Months</option>
            <option value="24">24 Months</option>
            <option value="36">36 Months</option>
          </Select>
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Expected Renewal Start Date *</span>
          <Input
            aria-label="Expected Renewal Start Date"
            type="date"
            min={agreement.endDate}
            value={proposedStartDate}
            onChange={(e) => setProposedStartDate(e.target.value)}
          />
        </label>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/40">
        <span className="text-slate-500">Expected Renewal Window: </span>
        <strong className="text-slate-900 dark:text-white">
          {expectedWindow.proposedStartDate} &rarr; {expectedWindow.proposedEndDate}
        </strong>
      </div>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Message to Property Owner (Optional)</span>
        <Textarea
          aria-label="Renewal Message to Owner"
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Mention preferred lease clauses or rent escalation terms..."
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

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" variant="secondary">
          <Send className="h-3.5 w-3.5" /> Submit Renewal Request
        </Button>
      </div>
    </form>
  );
};
