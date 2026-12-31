import React from 'react';
import { CheckCircle2, Download } from 'lucide-react';
import { Button } from '@/components/ui';
import type { RentPaymentReceiptDto } from '@/features/tenant/services/tenantPayment.service';
import { formatINR } from '@/utils';

export interface PaymentReceiptProps {
  receipt: RentPaymentReceiptDto;
  downloading?: boolean;
  onDownloadPdf: (receipt: RentPaymentReceiptDto) => void;
  onClose: () => void;
}

export const PaymentReceipt: React.FC<PaymentReceiptProps> = ({
  receipt,
  downloading = false,
  onDownloadPdf,
  onClose,
}) => {
  return (
    <div className="space-y-4 text-xs" aria-label="Rent payment receipt preview">
      <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#059669]" />
          <div>
            <p className="font-bold text-slate-900 dark:text-white">
              Verified Rent Payment Receipt
            </p>
            <p className="text-[11px] text-slate-500">
              Receipt #{receipt.receiptNumber}
            </p>
          </div>
        </div>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-300">
          SANDBOX RECEIPT
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-800">
        <div>
          <p className="text-slate-500">Property</p>
          <p className="font-semibold text-slate-900 dark:text-white">
            {receipt.propertyTitle}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Amount Paid</p>
          <p className="text-sm font-bold text-[#059669]">
            {formatINR(receipt.amount)}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Transaction Reference</p>
          <p className="font-mono font-semibold text-slate-900 dark:text-white">
            {receipt.transactionRef}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Razorpay Order / Payment ID</p>
          <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
            {receipt.razorpayOrderId ?? '—'} / {receipt.razorpayPaymentId ?? '—'}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Tenant &amp; Owner</p>
          <p className="font-semibold text-slate-900 dark:text-white">
            {receipt.tenantName} &rarr; {receipt.ownerName}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Billing Period &amp; Method</p>
          <p className="font-semibold text-slate-900 dark:text-white">
            {receipt.billingMonth} • {receipt.paymentMethod}
          </p>
        </div>
      </div>

      <p className="text-[11px] text-slate-500">
        Paid at: {receipt.paidAt ?? receipt.verifiedAt ?? 'Verified'} • Non-commercial sandbox receipt.
      </p>

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={downloading}
          onClick={() => onDownloadPdf(receipt)}
        >
          <Download className="h-3.5 w-3.5" />
          {downloading ? 'Preparing PDF...' : 'Download Receipt PDF'}
        </Button>
        <Button type="button" size="sm" variant="primary" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
};
