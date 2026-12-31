import React from 'react';
import { CalendarClock, RefreshCw } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { getLeaseExpiryCountdown } from '@/features/tenant/services/leaseRenewal.service';
import type { RentalAgreement } from '@/types';
import { formatINR } from '@/utils';

export interface LeaseExpiryCardProps {
  agreement: RentalAgreement;
  hasPendingRenewal?: boolean;
  onRenewLease: (agreement: RentalAgreement) => void;
}

export const LeaseExpiryCard: React.FC<LeaseExpiryCardProps> = ({
  agreement,
  hasPendingRenewal = false,
  onRenewLease,
}) => {
  const countdown = getLeaseExpiryCountdown(agreement.endDate, agreement.status);
  const eligible = !countdown.expired && !hasPendingRenewal;

  return (
    <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-bold text-slate-900 dark:text-white">
            {agreement.propertyTitle}
          </h4>
          <Badge variant={countdown.expired ? 'danger' : countdown.daysRemaining <= 60 ? 'warning' : 'success'}>
            <CalendarClock className="h-3 w-3" /> {countdown.label}
          </Badge>
        </div>
        <p className="text-xs text-slate-500">
          Owner: {agreement.ownerName} • Monthly Rent:{' '}
          <strong className="text-[#059669]">
            {formatINR(agreement.monthlyRent, 'RENT')}
          </strong>
        </p>
        <p className="text-xs text-slate-500">
          Current Lease Term: <strong>{agreement.startDate}</strong> &rarr;{' '}
          <strong>{agreement.endDate}</strong>
        </p>
      </div>

      <Button
        type="button"
        size="sm"
        variant={eligible ? 'secondary' : 'outline'}
        disabled={!eligible}
        onClick={() => onRenewLease(agreement)}
      >
        <RefreshCw className="h-3.5 w-3.5" />
        {hasPendingRenewal
          ? 'Renewal Pending'
          : countdown.expired
            ? 'Lease Expired'
            : 'Renew Lease'}
      </Button>
    </Card>
  );
};
