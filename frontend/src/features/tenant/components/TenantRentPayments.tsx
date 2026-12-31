import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Download, FileText, IndianRupee } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Badge, Button, Card, Modal } from '@/components/ui';
import { PaymentReceipt } from '@/features/tenant/components/PaymentReceipt';
import { RentPaymentForm } from '@/features/tenant/components/RentPaymentForm';
import {
  tenantPaymentService,
  type RentPaymentReceiptDto,
  type RentPaymentStatus,
  type RentPaymentSummary,
  type TenantRentPaymentDto,
} from '@/features/tenant/services/tenantPayment.service';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

const STATUS_BADGE_MAP: Record<
  RentPaymentStatus,
  { label: string; variant: 'warning' | 'success' | 'danger' }
> = {
  PENDING: { label: 'Pending', variant: 'warning' },
  SUCCESSFUL: { label: 'Successful', variant: 'success' },
  FAILED: { label: 'Failed', variant: 'danger' },
};

export const TenantRentPayments: React.FC = () => {
  const rentalAgreements = usePropertyStore((s) => s.rentalAgreements);
  const [payments, setPayments] = useState<TenantRentPaymentDto[]>([]);
  const [summary, setSummary] = useState<RentPaymentSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedReceipt, setSelectedReceipt] =
    useState<RentPaymentReceiptDto | null>(null);
  const [activePaymentIdForReceipt, setActivePaymentIdForReceipt] =
    useState<string | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    const res = await tenantPaymentService.listPayments();
    if (res.success && res.data) {
      setPayments(res.data.items);
      setSummary(res.data.summary);
    } else {
      toast.error(res.error ?? 'Failed to load rent payment history.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const handleOpenReceipt = async (payment: TenantRentPaymentDto) => {
    setReceiptLoading(true);
    setActivePaymentIdForReceipt(payment.id);
    const res = await tenantPaymentService.getPaymentReceipt(payment.id);
    setReceiptLoading(false);

    if (!res.success || !res.data) {
      toast.error(
        res.error ?? 'Receipts are only available after verified successful payment.',
      );
      setActivePaymentIdForReceipt(null);
      return;
    }

    setSelectedReceipt(res.data);
  };

  const handleDownloadPdf = async (
    paymentId: string,
    receiptNumber?: string | null,
  ) => {
    setDownloadingId(paymentId);
    const res = await tenantPaymentService.downloadReceiptPdf(
      paymentId,
      receiptNumber ?? undefined,
    );
    setDownloadingId(null);

    if (!res.success) {
      toast.error(res.error ?? 'Unable to download rent payment receipt PDF.');
      return;
    }
    toast.success(`Downloaded ${res.data?.fileName ?? 'rent receipt PDF'}.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rent Payments & Receipts"
        subtitle="Track upcoming rent due dates, initiate Razorpay sandbox payments, and download verified payment receipts."
      />

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="space-y-1">
            <p className="text-xs text-slate-500">Monthly Rent Due</p>
            <p className="flex items-center gap-1 font-display text-2xl font-bold text-[#059669]">
              <IndianRupee className="h-5 w-5" />
              {formatINR(summary.monthlyRentDue)}
            </p>
            <p className="text-[11px] text-slate-500">
              {summary.propertyTitle ?? 'No active lease'}
            </p>
          </Card>

          <Card className="space-y-1">
            <p className="text-xs text-slate-500">Upcoming Due Date</p>
            <p className="flex items-center gap-1.5 font-display text-lg font-bold text-slate-900 dark:text-white">
              <Calendar className="h-4 w-4 text-amber-500" />
              {summary.upcomingDueDate}
            </p>
            <p className="text-[11px] text-slate-500">
              Billing cycle: {summary.upcomingBillingMonth}
            </p>
          </Card>

          <Card className="space-y-1">
            <p className="text-xs text-slate-500">Verified Successful</p>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {summary.successfulCount}
            </p>
            <p className="text-[11px] text-slate-500">
              Receipts ready for download
            </p>
          </Card>

          <Card className="space-y-1">
            <p className="text-xs text-slate-500">Pending / Failed</p>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {summary.pendingCount} / {summary.failedCount}
            </p>
            <p className="text-[11px] text-slate-500">
              {summary.currentMonthPaid ? 'Current month paid' : 'Action pending'}
            </p>
          </Card>
        </div>
      )}

      <RentPaymentForm
        agreements={rentalAgreements}
        defaultBillingMonth={summary?.upcomingBillingMonth ?? '2027-01'}
        onPaymentInitiated={() => {
          void loadPayments();
        }}
      />

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Payment History ({payments.length})
          </h3>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Loading rent payment history...
          </p>
        ) : payments.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No rent payment records found yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3 font-semibold">Reference</th>
                  <th className="py-2 pr-3 font-semibold">Property</th>
                  <th className="py-2 pr-3 font-semibold">Amount</th>
                  <th className="py-2 pr-3 font-semibold">Method</th>
                  <th className="py-2 pr-3 font-semibold">Due Date</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => {
                  const badge = STATUS_BADGE_MAP[payment.status];
                  return (
                    <tr
                      key={payment.id}
                      className="border-b border-slate-100 last:border-0 dark:border-slate-800/70"
                    >
                      <td className="py-3 pr-3 font-mono">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {payment.transactionRef}
                        </p>
                        {payment.razorpayOrderId && (
                          <p className="text-[10px] text-slate-500">
                            {payment.razorpayOrderId}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3">{payment.propertyTitle}</td>
                      <td className="py-3 pr-3 font-semibold text-[#059669]">
                        {formatINR(payment.amount)}
                      </td>
                      <td className="py-3 pr-3">{payment.paymentMethod}</td>
                      <td className="py-3 pr-3">{payment.dueDate}</td>
                      <td className="py-3 pr-3">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </td>
                      <td className="py-3">
                        {payment.receiptEligible ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={receiptLoading}
                              onClick={() => void handleOpenReceipt(payment)}
                            >
                              <FileText className="h-3.5 w-3.5" /> View Receipt
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={downloadingId === payment.id}
                              onClick={() =>
                                void handleDownloadPdf(
                                  payment.id,
                                  payment.receiptNumber,
                                )
                              }
                            >
                              <Download className="h-3.5 w-3.5" /> PDF
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Pending verification
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(selectedReceipt)}
        onClose={() => {
          setSelectedReceipt(null);
          setActivePaymentIdForReceipt(null);
        }}
        title="Verified Rent Payment Receipt"
      >
        {selectedReceipt && activePaymentIdForReceipt && (
          <PaymentReceipt
            receipt={selectedReceipt}
            downloading={downloadingId === activePaymentIdForReceipt}
            onDownloadPdf={(r) =>
              void handleDownloadPdf(activePaymentIdForReceipt, r.receiptNumber)
            }
            onClose={() => {
              setSelectedReceipt(null);
              setActivePaymentIdForReceipt(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
};
