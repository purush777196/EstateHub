import React, { useState } from 'react';
import { Calendar, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Modal } from '@/components/ui';
import {
  leaseRenewalService,
  type LeaseRenewalDto,
  type LeaseRenewalStatus,
} from '@/features/tenant/services/leaseRenewal.service';

const RENEWAL_STATUS_BADGE: Record<
  LeaseRenewalStatus,
  { label: string; variant: 'warning' | 'success' | 'danger' | 'default' }
> = {
  PENDING: { label: 'Pending', variant: 'warning' },
  APPROVED: { label: 'Approved', variant: 'success' },
  REJECTED: { label: 'Rejected', variant: 'danger' },
  WITHDRAWN: { label: 'Withdrawn', variant: 'default' },
};

export interface LeaseRenewalHistoryProps {
  renewals: LeaseRenewalDto[];
  loading?: boolean;
  onWithdrawn: (updated: LeaseRenewalDto) => void;
}

export const LeaseRenewalHistory: React.FC<LeaseRenewalHistoryProps> = ({
  renewals,
  loading = false,
  onWithdrawn,
}) => {
  const [withdrawTarget, setWithdrawTarget] = useState<LeaseRenewalDto | null>(
    null,
  );
  const [withdrawing, setWithdrawing] = useState(false);

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);
    const res = await leaseRenewalService.withdrawRenewal(withdrawTarget.id);
    setWithdrawing(false);

    if (!res.success || !res.data) {
      toast.error(res.error ?? 'Unable to withdraw lease renewal request.');
      return;
    }

    toast.success(`Renewal request for ${res.data.propertyTitle} withdrawn.`);
    onWithdrawn(res.data);
    setWithdrawTarget(null);
  };

  return (
    <section className="space-y-3" aria-label="Lease Renewal Request History">
      <div>
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Renewal Request History ({renewals.length})
        </h3>
        <p className="text-xs text-slate-500">
          Existing leases remain unchanged until owner approval. Pending requests can be withdrawn below.
        </p>
      </div>

      {loading ? (
        <Card className="p-6 text-center text-xs text-slate-500">
          Loading renewal request history...
        </Card>
      ) : renewals.length === 0 ? (
        <Card className="p-6 text-center text-xs text-slate-500">
          No lease renewal requests submitted yet.
        </Card>
      ) : (
        <div className="space-y-3">
          {renewals.map((req) => {
            const badge = RENEWAL_STATUS_BADGE[req.status];
            return (
              <Card
                key={req.id}
                className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      {req.propertyTitle}
                    </h4>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    Owner: {req.ownerName} • Proposed Duration:{' '}
                    <strong>{req.proposedDurationMonths} months</strong>
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    Renewal Window: {req.proposedStartDate} &rarr;{' '}
                    {req.proposedEndDate}
                  </p>
                  {req.message && (
                    <p className="text-xs italic text-slate-500">
                      &ldquo;{req.message}&rdquo;
                    </p>
                  )}
                  {req.ownerDecisionNote && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      Owner note: {req.ownerDecisionNote}
                    </p>
                  )}
                </div>

                {req.canWithdraw && req.status === 'PENDING' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
                    onClick={() => setWithdrawTarget(req)}
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Withdraw
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(withdrawTarget)}
        onClose={() => {
          if (!withdrawing) setWithdrawTarget(null);
        }}
        title="Confirm Renewal Withdrawal"
      >
        {withdrawTarget && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 dark:text-slate-300">
              Withdraw your pending {withdrawTarget.proposedDurationMonths}-month
              lease renewal request for{' '}
              <strong className="text-slate-900 dark:text-white">
                {withdrawTarget.propertyTitle}
              </strong>
              ?
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={withdrawing}
                onClick={() => setWithdrawTarget(null)}
              >
                Keep Request
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                disabled={withdrawing}
                onClick={() => void handleConfirmWithdraw()}
              >
                {withdrawing ? 'Withdrawing...' : 'Confirm Withdrawal'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
};
