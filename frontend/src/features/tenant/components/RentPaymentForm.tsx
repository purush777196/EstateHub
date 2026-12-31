import React, { useEffect, useState } from 'react';
import { CreditCard, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Input, Select } from '@/components/ui';
import {
  tenantPaymentService,
  type InitiateRentPaymentResult,
} from '@/features/tenant/services/tenantPayment.service';
import type { RentalAgreement } from '@/types';
import { formatINR } from '@/utils';

export interface RentPaymentFormProps {
  agreements: RentalAgreement[];
  defaultBillingMonth: string;
  onPaymentInitiated: (result: InitiateRentPaymentResult) => void;
}

export const RentPaymentForm: React.FC<RentPaymentFormProps> = ({
  agreements,
  defaultBillingMonth,
  onPaymentInitiated,
}) => {
  const eligibleLeases = agreements.filter((a) => a.status !== 'EXPIRED');
  const [agreementId, setAgreementId] = useState(eligibleLeases[0]?.id ?? '');
  const [billingMonth, setBillingMonth] = useState(defaultBillingMonth);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'NETBANKING'>(
    'UPI',
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!agreementId && eligibleLeases[0]?.id) {
      setAgreementId(eligibleLeases[0].id);
    }
  }, [agreementId, eligibleLeases]);

  useEffect(() => {
    setBillingMonth(defaultBillingMonth);
  }, [defaultBillingMonth]);

  const selectedLease = eligibleLeases.find((l) => l.id === agreementId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLease) {
      toast.error('Please select an active rental agreement.');
      return;
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(billingMonth)) {
      toast.error('Enter a valid billing month (YYYY-MM).');
      return;
    }

    setSubmitting(true);
    const idempotencyKey = `rent-${selectedLease.id}-${billingMonth}-${Date.now()}`;
    const res = await tenantPaymentService.initiateRentPayment({
      agreementId: selectedLease.id,
      billingMonth,
      paymentMethod,
      idempotencyKey,
    });
    setSubmitting(false);

    if (!res.success || !res.data) {
      toast.error(res.error ?? 'Failed to initiate Razorpay sandbox rent payment.');
      return;
    }

    toast.success(
      res.message ?? 'Razorpay sandbox rent payment initiated successfully.',
    );
    onPaymentInitiated(res.data);
  };

  if (eligibleLeases.length === 0) {
    return (
      <Card className="p-4 text-xs text-slate-500">
        No active rental agreements available for rent payment initiation.
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Pay Monthly Rent (Razorpay Sandbox)
          </h3>
          <p className="text-xs text-slate-500">
            Payable rent amount is calculated strictly from your active lease record.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-300">
          <ShieldAlert className="h-3.5 w-3.5" /> Sandbox Mode Only
        </span>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-3 md:grid-cols-4">
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300 md:col-span-2">
          <span>Active Rental Agreement</span>
          <Select
            aria-label="Select rental agreement"
            value={agreementId}
            onChange={(e) => setAgreementId(e.target.value)}
          >
            {eligibleLeases.map((lease) => (
              <option key={lease.id} value={lease.id}>
                {lease.propertyTitle} ({formatINR(lease.monthlyRent, 'RENT')})
              </option>
            ))}
          </Select>
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Billing Month (YYYY-MM)</span>
          <Input
            aria-label="Billing Month"
            type="month"
            value={billingMonth}
            onChange={(e) => setBillingMonth(e.target.value)}
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Payment Method</span>
          <Select
            aria-label="Payment Method"
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as 'UPI' | 'CARD' | 'NETBANKING')
            }
          >
            <option value="UPI">UPI (Sandbox)</option>
            <option value="CARD">Debit / Credit Card (Sandbox)</option>
            <option value="NETBANKING">NetBanking (Sandbox)</option>
          </Select>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800/60 md:col-span-4">
          <div>
            <span className="text-slate-500">Lease Monthly Rent Payable: </span>
            <strong className="text-sm text-[#059669]">
              {selectedLease ? formatINR(selectedLease.monthlyRent, 'RENT') : '—'}
            </strong>
            <span className="ml-3 text-slate-500">
              Due Date: <strong>{billingMonth}-05</strong>
            </span>
          </div>
          <Button type="submit" variant="secondary" disabled={submitting}>
            <CreditCard className="h-4 w-4" />
            {submitting ? 'Initiating Sandbox...' : 'Pay Rent'}
          </Button>
        </div>
      </form>
    </Card>
  );
};
