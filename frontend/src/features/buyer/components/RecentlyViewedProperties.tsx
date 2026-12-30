import React from 'react';
import { Clock, Search, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PropertyCard } from '@/components/property';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { useViewHistory } from '@/features/buyer/hooks/useViewHistory';

function formatViewedTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export interface RecentlyViewedPropertiesProps {
  limit?: number;
}

export const RecentlyViewedProperties: React.FC<RecentlyViewedPropertiesProps> = ({
  limit = 6,
}) => {
  const {
    entries,
    totalCount,
    loading,
    error,
    removeHistoryEntry,
    clearViewHistory,
    refreshHistory,
  } = useViewHistory({ autoFetch: true, limit });

  return (
    <section className="space-y-4" aria-label="Recently Viewed Properties">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Recently Viewed
          </h3>
          <Badge variant="default">
            <span data-testid="view-history-count">{totalCount} Viewed</span>
          </Badge>
        </div>

        {totalCount > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void clearViewHistory()}
          >
            <Trash2 className="h-3.5 w-3.5" /> Clear History
          </Button>
        )}
      </div>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading recently viewed properties">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : error ? (
        <ErrorState
          title="Viewing History Unavailable"
          message={error}
          onRetry={() => void refreshHistory()}
        />
      ) : entries.length === 0 ? (
        <EmptyState
          title="No recently viewed properties"
          description="Properties you inspect will appear here newest first so you can revisit them anytime."
          action={
            <Link to="/buyer/discover">
              <Button variant="secondary" size="sm">
                <Search className="h-4 w-4" /> Discover Properties
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map(({ property, viewedAt }) => (
            <div key={property.id} className="space-y-2" data-testid={`view-history-item-${property.id}`}>
              <PropertyCard property={property} compact />
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#059669]" />
                  <time dateTime={viewedAt}>
                    Viewed {formatViewedTimestamp(viewedAt)}
                  </time>
                </span>
                <button
                  type="button"
                  onClick={() => void removeHistoryEntry(property.id)}
                  aria-label={`Remove ${property.title} from viewing history`}
                  className="inline-flex items-center gap-1 font-medium text-red-600 hover:underline dark:text-red-400"
                >
                  <X className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
