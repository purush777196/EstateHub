import React from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type {
  MoveActivityEntry,
  MoveStatus,
  TenancyMoveRecordDto,
} from '@/features/tenant/services/tenantMove.service';
import { formatINR } from '@/utils';

const MOVE_STATUS_BADGE: Record<
  MoveStatus,
  { label: string; variant: 'info' | 'warning' | 'success' | 'danger' | 'default' }
> = {
  SUBMITTED: { label: 'Submitted', variant: 'info' },
  REQUESTED: { label: 'Requested', variant: 'info' },
  INSPECTION_PENDING: { label: 'Inspection Pending', variant: 'warning' },
  OWNER_APPROVED: { label: 'Owner Approved', variant: 'success' },
  COMPLETED: { label: 'Completed', variant: 'success' },
  CANCELLED: { label: 'Cancelled', variant: 'danger' },
};

export interface MoveHistoryProps {
  records: TenancyMoveRecordDto[];
  activities: MoveActivityEntry[];
  loading?: boolean;
}

export const MoveHistory: React.FC<MoveHistoryProps> = ({
  records,
  activities,
  loading = false,
}) => {
  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <h3 className="font-bold text-slate-900 dark:text-white">
          Move-In &amp; Move-Out History ({records.length})
        </h3>
        {loading ? (
          <p className="text-xs text-slate-500">Loading move history...</p>
        ) : records.length === 0 ? (
          <p className="text-xs text-slate-500">
            No move-in or move-out records logged yet.
          </p>
        ) : (
          <div className="space-y-3">
            {records.map((rec) => {
              const badge = MOVE_STATUS_BADGE[rec.status];
              return (
                <div
                  key={rec.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {rec.moveType === 'MOVE_IN'
                          ? 'Move-In Checklist'
                          : 'Move-Out Request'}{' '}
                        — {rec.propertyTitle}
                      </span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    <p className="text-slate-500">
                      Move Date: <strong>{rec.moveDate}</strong> • Inspection:{' '}
                      <strong>{rec.inspectionStatus}</strong> • Deposit Refund:{' '}
                      <strong>{rec.refundStatus.replace(/_/g, ' ')}</strong> (
                      {formatINR(rec.depositAmount)})
                    </p>
                    {rec.reason && (
                      <p className="text-slate-600 dark:text-slate-300">
                        Reason: {rec.reason}
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {rec.createdAt.slice(0, 10)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h3 className="font-bold text-slate-900 dark:text-white">
          Move Progress Timeline
        </h3>
        {activities.length === 0 ? (
          <p className="text-xs text-slate-500">
            Activity timeline events will appear here after move-in or move-out actions.
          </p>
        ) : (
          <ol
            className="space-y-3 border-l-2 border-emerald-200 pl-4 dark:border-emerald-900/60"
            aria-label="Move management timeline"
          >
            {activities.map((act) => (
              <li key={act.id} className="relative space-y-0.5 text-xs">
                <span
                  aria-hidden="true"
                  className="absolute top-1 -left-[21px] h-2.5 w-2.5 rounded-full bg-[#059669] ring-4 ring-white dark:ring-slate-900"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                    {act.action.replace(/_/g, ' ')}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" />
                    {act.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
};
