import React, { useCallback, useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PropertyCard } from '@/components/property';
import { Button, Card, EmptyState, ErrorState, Input, Pagination, Skeleton } from '@/components/ui';
import { propertyService } from '@/services';
import type { PaginationMeta } from '@/services/apiClient';
import type { Property } from '@/types';

export const BuyerPropertySearch: React.FC<{ pageSize?: number }> = ({ pageSize = 9 }) => {
  const [inputQuery, setInputQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Property[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: pageSize,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(
    async (q: string, targetPage: number) => {
      setLoading(true);
      setError(null);
      const res = await propertyService.searchSaleProperties({
        q,
        page: targetPage,
        limit: pageSize,
      });
      if (res.success && res.data) {
        setItems(res.data);
        setPagination(
          res.pagination ?? {
            page: targetPage,
            limit: pageSize,
            total: res.data.length,
            totalPages: res.data.length === 0 ? 0 : 1,
          },
        );
      } else {
        setError(res.error || 'Failed to search sale properties.');
        setItems([]);
      }
      setLoading(false);
    },
    [pageSize],
  );

  useEffect(() => {
    void runSearch(activeQuery, page);
  }, [activeQuery, page, runSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setActiveQuery(inputQuery.trim());
  };

  const handleClear = () => {
    setInputQuery('');
    setPage(1);
    setActiveQuery('');
  };

  return (
    <div className="space-y-5">
      <Card>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search sale properties by title, city, or locality"
              placeholder="Search sale properties by title, city, or locality..."
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" variant="secondary">
              <Search className="h-4 w-4" /> Search
            </Button>
            {(inputQuery || activeQuery) && (
              <Button type="button" variant="outline" onClick={handleClear}>
                <X className="h-4 w-4" /> Clear
              </Button>
            )}
          </div>
        </form>
        <p className="mt-2 text-xs text-slate-500">
          Showing {items.length} of {pagination.total} published sale properties
          {activeQuery ? ` matching "${activeQuery}"` : ''}
        </p>
      </Card>

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading search results">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : error ? (
        <ErrorState
          title="Property Search Unavailable"
          message={error}
          onRetry={() => void runSearch(activeQuery, page)}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching sale properties found"
          description="Try another property title, city, or locality keyword, or clear your search."
          action={
            <Button variant="secondary" onClick={handleClear}>
              Clear Search
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((prop) => (
              <PropertyCard key={prop.id} property={prop} />
            ))}
          </div>
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
};
