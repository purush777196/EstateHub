import React from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { RentalApplicationStatus, RentalApplicationTimelineEvent } from '@/types';

export interface ApplicationTimelineProps {
  events: RentalApplicationTimelineEvent[];
  currentStatus: RentalApplicationStatus;
}

interface StageStep {
  key: 'SUBMITTED' | 'UNDER_REVIEW' | 'DECISION';
  label: string;
  completed: boolean;
  active: boolean;
  rejectedOrWithdrawn?: boolean;
}

function getStages(status: RentalApplicationStatus): StageStep[] {
  const isTerminal =
    status === 'APPROVED' || status === 'REJECTED' || status === 'WITHDRAWN';

  const decisionLabel =
    status === 'APPROVED'
      ? 'Approved'
      : status === 'REJECTED'
        ? 'Rejected'
        : status === 'WITHDRAWN'
          ? 'Withdrawn'
          : 'Decision';

  return [
    {
      key: 'SUBMITTED',
      label: 'Submitted',
      completed: status !== 'SUBMITTED',
      active: status === 'SUBMITTED',
    },
    {
      key: 'UNDER_REVIEW',
      label: 'Under Review',
      completed: isTerminal && status !== 'WITHDRAWN',
      active: status === 'UNDER_REVIEW',
    },
    {
      key: 'DECISION',
      label: decisionLabel,
      completed: status === 'APPROVED',
      active: isTerminal,
      rejectedOrWithdrawn: status === 'REJECTED' || status === 'WITHDRAWN',
    },
  ];
}

export const ApplicationTimeline: React.FC<ApplicationTimelineProps> = ({
  events,
  currentStatus,
}) => {
  const stages = getStages(currentStatus);

  return (
    <div className="space-y-4">
      <div
        className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
        aria-label="Application progress stages"
      >
        {stages.map((stage) => (
          <div key={stage.key} className="flex items-center gap-2 text-xs">
            {stage.rejectedOrWithdrawn ? (
              <XCircle className="h-4 w-4 shrink-0 text-red-500" />
            ) : stage.completed || stage.active ? (
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  stage.active && currentStatus !== 'APPROVED'
                    ? 'text-amber-500'
                    : 'text-[#059669]'
                }`}
              />
            ) : (
              <Clock className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
            )}
            <span
              className={
                stage.active || stage.completed
                  ? 'font-semibold text-slate-900 dark:text-white'
                  : 'text-slate-400'
              }
            >
              {stage.label}
            </span>
          </div>
        ))}
      </div>

      {events.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
          No application progress events recorded yet.
        </p>
      ) : (
        <ol
          className="space-y-3 border-l-2 border-emerald-200 pl-4 dark:border-emerald-900/60"
          aria-label="Application progress timeline"
        >
          {events.map((event) => (
            <li key={event.id} className="relative space-y-1">
              <span
                aria-hidden="true"
                className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full bg-[#059669] ring-4 ring-white dark:ring-slate-900"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900 dark:text-white">
                  {event.action}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  {event.date.slice(0, 10)}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                By <span className="font-medium">{event.actor}</span>
              </p>
              {event.note && (
                <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  {event.note}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
