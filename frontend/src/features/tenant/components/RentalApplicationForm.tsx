import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Select, Textarea } from '@/components/ui';
import {
  rentalApplicationService,
  type TenantRentalApplicationDto,
} from '@/features/tenant/services/rentalApplication.service';
import { tenantProfileService } from '@/features/tenant/services/tenantProfile.service';
import {
  getTodayIsoDate,
  rentalApplicationFormSchema,
  type RentalApplicationFormValues,
} from '@/features/tenant/utils/rentalApplicationValidation';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';
import { formatINR } from '@/utils';

function getDefaultMoveInDate(): string {
  return new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
}

export interface RentalApplicationFormProps {
  property?: Property;
  onSubmitted?: (application: TenantRentalApplicationDto) => void;
  onCancel?: () => void;
}

export const RentalApplicationForm: React.FC<RentalApplicationFormProps> = ({
  property: fixedProperty,
  onSubmitted,
  onCancel,
}) => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const allProperties = usePropertyStore((s) => s.properties);
  const availableRentals = allProperties.filter(
    (p) => p.intent === 'RENT' && p.listingStatus === 'PUBLISHED',
  );

  const [propertyId, setPropertyId] = useState(
    fixedProperty?.id ?? availableRentals[0]?.id ?? '',
  );
  const [applicantName, setApplicantName] = useState(currentUser?.name ?? 'Sneha Nair');
  const [applicantPhone, setApplicantPhone] = useState(
    currentUser?.phone ?? '+91 98490 55443',
  );
  const [employmentInfo, setEmploymentInfo] = useState('Software Engineer');
  const [moveInDate, setMoveInDate] = useState(getDefaultMoveInDate);
  const [leaseDurationMonths, setLeaseDurationMonths] = useState('11');
  const [occupantsCount, setOccupantsCount] = useState('2');
  const [message, setMessage] = useState('');

  const [validationError, setValidationError] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<RentalApplicationFormValues | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (fixedProperty?.id) {
      setPropertyId(fixedProperty.id);
    }
  }, [fixedProperty?.id]);

  // Pre-fill form with tenant profile details
  useEffect(() => {
    let cancelled = false;
    tenantProfileService.getProfile().then((res) => {
      if (cancelled || !res.success || !res.data) return;
      const profile = res.data;
      if (profile.fullName) setApplicantName(profile.fullName);
      if (profile.phone) setApplicantPhone(profile.phone);
      const combinedEmployment = [profile.occupation, profile.employmentDetails]
        .filter(Boolean)
        .join(' — ');
      if (combinedEmployment) setEmploymentInfo(combinedEmployment);
      if (
        profile.expectedMoveInDate &&
        profile.expectedMoveInDate >= getTodayIsoDate()
      ) {
        setMoveInDate(profile.expectedMoveInDate);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const targetProperty =
    fixedProperty ?? availableRentals.find((p) => p.id === propertyId);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = {
      propertyId: fixedProperty?.id ?? propertyId,
      applicantName: applicantName.trim(),
      applicantPhone: applicantPhone.trim(),
      employmentInfo: employmentInfo.trim(),
      moveInDate,
      leaseDurationMonths: Number(leaseDurationMonths),
      occupantsCount: Number(occupantsCount),
      message: message.trim() || undefined,
    };

    const parsed = rentalApplicationFormSchema.safeParse(candidate);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Please check all required fields.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setValidationError(null);
    setPendingConfirmation(parsed.data);
  };

  const handleConfirmAndSend = async () => {
    if (!pendingConfirmation) return;
    setSubmitting(true);
    const res = await rentalApplicationService.submitApplication(pendingConfirmation);
    setSubmitting(false);

    if (res.success && res.data) {
      toast.success(res.message || 'Rental application submitted successfully.');
      setPendingConfirmation(null);
      setMessage('');
      onSubmitted?.(res.data);
      return;
    }

    const errMsg = res.error || 'Failed to submit rental application.';
    setValidationError(errMsg);
    setPendingConfirmation(null);
    toast.error(errMsg);
  };

  if (pendingConfirmation) {
    return (
      <div
        role="region"
        aria-label="Application confirmation dialog"
        className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20"
      >
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-[#059669]" />
          <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Confirm Rental Application
          </h4>
        </div>

        <div className="grid gap-2 rounded-xl bg-white p-3 text-xs sm:grid-cols-2 dark:bg-slate-900">
          <p>
            Property: <strong>{targetProperty?.title ?? pendingConfirmation.propertyId}</strong>
          </p>
          <p>
            Monthly Rent:{' '}
            <strong className="text-[#059669]">
              {targetProperty ? formatINR(targetProperty.price, 'RENT') : '—'}
            </strong>
          </p>
          <p>
            Owner: <strong>{targetProperty?.ownerName ?? 'Property Owner'}</strong>
          </p>
          <p>
            Applicant: <strong>{pendingConfirmation.applicantName}</strong>
          </p>
          <p>
            Move-In Date: <strong>{pendingConfirmation.moveInDate}</strong>
          </p>
          <p>
            Duration: <strong>{pendingConfirmation.leaseDurationMonths} months</strong> &bull;{' '}
            <strong>{pendingConfirmation.occupantsCount} occupants</strong>
          </p>
          {pendingConfirmation.message && (
            <p className="sm:col-span-2 text-slate-600 dark:text-slate-300">
              Message: {pendingConfirmation.message}
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submitting}
            onClick={() => setPendingConfirmation(null)}
          >
            Back to Edit
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={() => void handleConfirmAndSend()}
          >
            <Send className="h-3.5 w-3.5" />{' '}
            {submitting ? 'Submitting...' : 'Confirm & Submit Application'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleReviewSubmit} className="space-y-3" noValidate>
      {!fixedProperty && (
        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Available Rental Property *</span>
          <Select
            aria-label="Available Rental Property"
            value={propertyId}
            onChange={(e) => {
              setValidationError(null);
              setPropertyId(e.target.value);
            }}
          >
            {availableRentals.map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.title} ({formatINR(prop.price, 'RENT')})
              </option>
            ))}
          </Select>
        </label>
      )}

      {fixedProperty && (
        <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
          <p className="font-bold text-slate-900 dark:text-white">{fixedProperty.title}</p>
          <p className="text-[#059669]">
            {formatINR(fixedProperty.price, 'RENT')} &bull; Owner: {fixedProperty.ownerName}
          </p>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Full Name *</span>
          <Input
            aria-label="Applicant Full Name"
            value={applicantName}
            onChange={(e) => {
              setValidationError(null);
              setApplicantName(e.target.value);
            }}
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Phone Number *</span>
          <Input
            aria-label="Applicant Phone"
            value={applicantPhone}
            onChange={(e) => {
              setValidationError(null);
              setApplicantPhone(e.target.value);
            }}
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300 sm:col-span-2">
          <span>Occupation &amp; Employment Details *</span>
          <Input
            aria-label="Employment Info"
            value={employmentInfo}
            onChange={(e) => {
              setValidationError(null);
              setEmploymentInfo(e.target.value);
            }}
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Preferred Move-In Date *</span>
          <Input
            type="date"
            aria-label="Preferred Move-In Date"
            min={getTodayIsoDate()}
            value={moveInDate}
            onChange={(e) => {
              setValidationError(null);
              setMoveInDate(e.target.value);
            }}
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Duration (Months) *</span>
            <Input
              type="number"
              min={1}
              max={60}
              aria-label="Expected Rental Duration (Months)"
              value={leaseDurationMonths}
              onChange={(e) => {
                setValidationError(null);
                setLeaseDurationMonths(e.target.value);
              }}
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Occupants *</span>
            <Input
              type="number"
              min={1}
              max={20}
              aria-label="Number of Occupants"
              value={occupantsCount}
              onChange={(e) => {
                setValidationError(null);
                setOccupantsCount(e.target.value);
              }}
            />
          </label>
        </div>
      </div>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Message to Property Owner (Optional)</span>
        <Textarea
          rows={2}
          aria-label="Message to Property Owner"
          placeholder="Share preferred lease terms, parking needs, or family details..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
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

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {onCancel && (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="secondary" size="sm">
          <FileText className="h-3.5 w-3.5" /> Submit Application
        </Button>
      </div>
    </form>
  );
};
