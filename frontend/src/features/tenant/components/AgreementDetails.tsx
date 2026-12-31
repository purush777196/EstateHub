import React, { useState } from 'react';
import { Calendar, Download, FileText, Home, User } from 'lucide-react';
import { Button, StatusBadge } from '@/components/ui';
import { AgreementPreview } from '@/features/tenant/components/AgreementPreview';
import type { TenantRentalAgreementDto } from '@/features/tenant/services/tenantAgreement.service';
import { formatINR } from '@/utils';

export interface AgreementDetailsProps {
  agreement: TenantRentalAgreementDto;
  initialView?: 'details' | 'preview';
  downloading?: boolean;
  onDownload: (agreement: TenantRentalAgreementDto) => void;
  onRequestRenewal?: (agreement: TenantRentalAgreementDto) => void;
  onClose: () => void;
}

export const AgreementDetails: React.FC<AgreementDetailsProps> = ({
  agreement,
  initialView = 'details',
  downloading = false,
  onDownload,
  onRequestRenewal,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'details' | 'preview'>(initialView);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={viewMode === 'details' ? 'primary' : 'outline'}
            onClick={() => setViewMode('details')}
          >
            Agreement Details
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === 'preview' ? 'primary' : 'outline'}
            onClick={() => setViewMode('preview')}
          >
            <FileText className="h-3.5 w-3.5" /> Document Preview
          </Button>
        </div>
        <StatusBadge status={agreement.status} />
      </div>

      {viewMode === 'preview' ? (
        <AgreementPreview
          agreement={agreement}
          downloading={downloading}
          onDownload={onDownload}
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
            <div className="flex items-start gap-2">
              <Home className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  {agreement.propertyTitle}
                </p>
                <p className="text-slate-500">{agreement.propertyAddress}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
              <p className="flex items-center gap-1 text-slate-500">
                <User className="h-3.5 w-3.5" /> Property Owner
              </p>
              <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                {agreement.ownerName}
              </p>
              {agreement.ownerEmail && (
                <p className="text-[11px] text-slate-500">{agreement.ownerEmail}</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
              <p className="flex items-center gap-1 text-slate-500">
                <Calendar className="h-3.5 w-3.5" /> Remaining Lease Duration
              </p>
              <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                {agreement.remainingDurationLabel}
              </p>
              <p className="text-[11px] text-slate-500">
                {agreement.remainingDays} days remaining
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
              <p className="text-slate-500">Monthly Rent</p>
              <p className="mt-1 text-sm font-bold text-[#059669]">
                {formatINR(agreement.monthlyRent, 'RENT')}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
              <p className="text-slate-500">Security Deposit</p>
              <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {formatINR(agreement.securityDeposit)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
              <p className="text-slate-500">Start Date</p>
              <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                {agreement.startDate}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
              <p className="text-slate-500">Expiry Date</p>
              <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                {agreement.endDate}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              Agreement Terms
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-300">
              {agreement.terms}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        {onRequestRenewal &&
          agreement.status !== 'EXPIRED' &&
          agreement.status !== 'RENEWAL_REQUESTED' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onRequestRenewal(agreement)}
            >
              Request Renewal
            </Button>
          )}
        <Button
          type="button"
          size="sm"
          variant={agreement.hasDocument ? 'secondary' : 'outline'}
          disabled={downloading}
          onClick={() => onDownload(agreement)}
        >
          <Download className="h-3.5 w-3.5" />
          {downloading ? 'Downloading...' : 'Download PDF'}
        </Button>
        <Button type="button" size="sm" variant="primary" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
};
