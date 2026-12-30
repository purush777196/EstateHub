import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Eye, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader, SafeImage } from '@/components/common';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui';
import { usePropertyComparison } from '@/features/buyer/hooks/usePropertyComparison';
import { buildComparisonRows } from '@/features/buyer/utils/comparisonUtils';
import { cn } from '@/utils';

export interface PropertyComparisonProps {
  browsePath?: string;
}

export const PropertyComparison: React.FC<PropertyComparisonProps> = ({
  browsePath = '/buyer/discover',
}) => {
  const {
    comparedProperties,
    count,
    maxCount,
    loading,
    error,
    removeFromComparison,
    clearComparison,
  } = usePropertyComparison({ autoFetchMissing: true });
  const [differencesOnly, setDifferencesOnly] = useState(false);

  const rows = useMemo(
    () => buildComparisonRows(comparedProperties),
    [comparedProperties],
  );

  const visibleRows = useMemo(
    () => (differencesOnly ? rows.filter((row) => row.isDifferent) : rows),
    [differencesOnly, rows],
  );

  const differenceCount = useMemo(
    () => rows.filter((row) => row.isDifferent).length,
    [rows],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Side-by-Side Property Comparison"
        subtitle={`Compare up to ${maxCount} properties across normalized price, location, area, rooms, furnishing, and amenities.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold">
              <span data-testid="comparison-count">
                {count} / {maxCount} Selected
              </span>
            </Badge>
            {count > 1 && (
              <Button
                type="button"
                size="sm"
                variant={differencesOnly ? 'secondary' : 'outline'}
                onClick={() => setDifferencesOnly((prev) => !prev)}
                aria-pressed={differencesOnly}
              >
                <Eye className="h-4 w-4" />
                {differencesOnly ? 'Show All Attributes' : `Differences Only (${differenceCount})`}
              </Button>
            )}
            {count > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={clearComparison}>
                <Trash2 className="h-4 w-4" /> Clear Comparison
              </Button>
            )}
          </div>
        }
      />

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
        >
          {error}
        </p>
      )}

      {loading && count === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading comparison">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : count === 0 ? (
        <EmptyState
          title="No properties selected for comparison"
          description="Click the Compare button on up to four property cards to inspect specifications side by side."
          action={
            <Link to={browsePath}>
              <Button variant="secondary">
                <ArrowLeftRight className="h-4 w-4" /> Browse Properties
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          {count === 1 && (
            <Card className="border-amber-200/80 bg-amber-50/50 py-3 text-xs text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
              Select at least one more property (up to {maxCount}) to highlight differences side by side.
            </Card>
          )}

          <Card className="overflow-x-auto p-0">
            <table
              className="w-full min-w-[640px] border-collapse text-left text-sm"
              aria-label="Property comparison table"
            >
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th
                    scope="col"
                    className="sticky left-0 z-10 w-44 bg-white p-4 align-top text-xs font-bold tracking-wide text-slate-500 uppercase dark:bg-slate-900"
                  >
                    Specification
                  </th>
                  {comparedProperties.map((prop) => (
                    <th
                      key={prop.id}
                      scope="col"
                      className="min-w-[200px] p-4 align-top"
                    >
                      <div className="space-y-2">
                        <SafeImage
                          src={prop.images[0]}
                          alt={prop.title}
                          className="h-32 w-full rounded-xl object-cover"
                        />
                        <Link
                          to={`/properties/${prop.id}`}
                          className="line-clamp-2 font-display text-sm font-bold text-slate-900 hover:text-[#059669] dark:text-white"
                        >
                          {prop.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeFromComparison(prop.id)}
                          aria-label={`Remove ${prop.title} from comparison`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                        >
                          <X className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={comparedProperties.length + 1}
                      className="p-6 text-center text-xs text-slate-500"
                    >
                      All compared attributes match across the selected properties.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr
                      key={row.key}
                      data-different={row.isDifferent ? 'true' : 'false'}
                      className={cn(
                        row.isDifferent &&
                          'bg-amber-50/60 dark:bg-amber-950/20',
                      )}
                    >
                      <th
                        scope="row"
                        className={cn(
                          'sticky left-0 z-10 p-4 align-top text-xs font-semibold text-slate-600 dark:text-slate-300',
                          row.isDifferent
                            ? 'bg-amber-50/95 dark:bg-slate-900'
                            : 'bg-white dark:bg-slate-900',
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{row.label}</span>
                          {row.isDifferent && (
                            <Badge variant="warning">Differs</Badge>
                          )}
                        </div>
                      </th>
                      {row.values.map((cell) => (
                        <td
                          key={`${row.key}-${cell.propertyId}`}
                          className="p-4 align-top text-xs text-slate-700 dark:text-slate-200"
                        >
                          {row.key === 'amenities' && cell.amenities && cell.amenities.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {cell.amenities.map((amenity) => (
                                <Badge key={amenity} variant="default">
                                  {amenity}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <div
                                className={cn(
                                  row.key === 'price' && 'font-bold text-[#059669]',
                                )}
                              >
                                {cell.display}
                              </div>
                              {cell.secondary && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {cell.secondary}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
};
