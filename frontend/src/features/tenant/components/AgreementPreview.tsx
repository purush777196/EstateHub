import React from 'react';
import { Download, FileCheck2, FileWarning } from 'lucide-react';
import { Button, StatusBadge } from '@/components/ui';
import type { TenantRentalAgreementDto } from '@/features/tenant/services/tenantAgreement.service';
import { formatINR } from '@/utils';

export interface AgreementPreviewProps {
  agreement: TenantRentalAgreementDto;
  downloading?: boolean;
  onDownload: (agreement: TenantRentalAgreementDto) => void;
}

export const AgreementPreview: React.FC<AgreementPreviewProps> = ({
  agreement,
  downloading = false,
  onDownload,
}) => {
  return (
    <div
      className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/60"
      aria-label="Rental agreement document preview"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-700">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Lease Record Preview • {agreement.id}
          </p>
          <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {agreement.propertyTitle}
          </h4>
          <p className="text-xs text-slate-500">{agreement.propertyAddress}</p>
        </div>
        <StatusBadge status={agreement.status} />
      </div>

      <div className="grid gap-3 text-xs sm:grid-cols-2">
        <div className="rounded-lg bg-white p-2.5 dark:bg-slate-800/70">
          <p className="text-slate-500">Lessor (Property Owner)</p>
          <p className="font-semibold text-slate-900 dark:text-white">
            {agreement.ownerName}
          </p>
        </div>
        <div className="rounded-lg bg-white p-2.5 dark:bg-slate-800/70">
          <p className="text-slate-500">Lessee (Tenant)</p>
          <p className="font-semibold text-slate-900 dark:text-white">
            {agreement.tenantName}
          </p>
        </div>
        <div className="rounded-lg bg-white p-2.5 dark:bg-slate-800/70">
          <p className="text-slate-500">Monthly Rent &amp; Deposit</p>
          <p className="font-semibold text-[#059669]">
            {formatINR(agreement.monthlyRent, 'RENT')} • Deposit{' '}
            {formatINR(agreement.securityDeposit)}
          </p>
        </div>
        <div className="rounded-lg bg-white p-2.5 dark:bg-slate-800/70">
          <p className="text-slate-500">Lease Period</p>
          <p className="font-semibold text-slate-900 dark:text-white">
            {agreement.startDate} to {agreement.endDate} (
            {agreement.remainingDurationLabel})
          </p>
        </div>
      </div>

      <div className="space-y-1 rounded-lg bg-white p-3 text-xs dark:bg-slate-800/70">
        <p className="font-semibold text-slate-700 dark:text-slate-200">
          Recorded Agreement Terms
        </p>
        <p className="whitespace-pre-line text-slate-600 dark:text-slate-300">
          {agreement.terms}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
        {agreement.hasDocument ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-[#059669]">
            <FileCheck2 className="h-4 w-4" />
            Authorized PDF: {agreement.documentName ?? 'agreement.pdf'}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
            <FileWarning className="h-4 w-4" />
            Signed agreement PDF not yet uploaded by owner.
          </span>
        )}

        <Button
          type="button"
          size="sm"
          variant={agreement.hasDocument ? 'primary' : 'outline'}
          disabled={downloading}
          onClick={() => onDownload(agreement)}
        >
          <Download className="h-3.5 w-3.5" />
          {downloading ? 'Downloading...' : 'Download PDF'}
        </Button>
      </div>
    </div>
  );
};
