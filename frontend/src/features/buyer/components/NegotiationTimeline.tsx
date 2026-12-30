import React from 'react';
import { Clock } from 'lucide-react';
import type { OfferTimelineItem } from '@/features/buyer/services/offers.service';
import { formatINR } from '@/utils';

export interface NegotiationTimelineProps {
  events: OfferTimelineItem[];
}

export const NegotiationTimeline: React.FC<NegotiationTimelineProps> = ({
  events,
}) => {
  if (events.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
        No negotiation events recorded yet.
      </p>
    );
  }

  return (
    <ol className="space-y-3 border-l-2 border-emerald-200 pl-4 dark:border-emerald-900/60" aria-label="Negotiation history timeline">
      {events.map((event, idx) => (
        <li key={event.id ?? `${event.date}-${idx}`} className="relative space-y-1">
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
            {event.amount !== undefined && ` • ${formatINR(event.amount)}`}
          </p>
          {event.note && (
            <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
              {event.note}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
};
