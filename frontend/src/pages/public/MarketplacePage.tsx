import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutGrid, List, Map as MapIcon } from 'lucide-react';
import { Breadcrumbs, PageHeader } from '@/components/common';
import { PropertyCard, PropertyFiltersBar } from '@/components/property';
import { DEFAULT_PROPERTY_FILTERS, type PropertyFilterState } from '@/constants';
import { PropertyMap } from '@/components/property/PropertyMap';
import { Badge, Button, Card, EmptyState, Pagination } from '@/components/ui';
import { useDebounce } from '@/hooks';
import { usePropertyStore } from '@/store/propertyStore';
import type { ListingIntent, PropertyCategory } from '@/types';
import { formatArea, formatINR } from '@/utils';
import { Link } from 'react-router-dom';

export const MarketplacePage: React.FC<{
  title: string;
  subtitle: string;
  presetIntent?: ListingIntent;
  presetCategory?: PropertyCategory;
  featuredOnly?: boolean;
  defaultView?: 'grid' | 'list' | 'map';
}> = ({ title, subtitle, presetIntent, presetCategory, featuredOnly = false, defaultView = 'grid' }) => {
  const [searchParams] = useSearchParams();
  const properties = usePropertyStore((s) => s.properties);

  const [view, setView] = useState<'grid' | 'list' | 'map'>(defaultView);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<PropertyFilterState>({
    ...DEFAULT_PROPERTY_FILTERS,
    intent: presetIntent ?? 'ALL',
    category: presetCategory ?? (searchParams.get('category') as PropertyCategory) ?? 'ALL',
    city: searchParams.get('city') ?? 'ALL',
    search: searchParams.get('q') ?? '',
    maxPrice: searchParams.get('maxPrice') ?? '',
  });

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      intent: presetIntent ?? prev.intent,
      category: presetCategory ?? ((searchParams.get('category') as PropertyCategory) || prev.category),
      city: searchParams.get('city') || prev.city,
      search: searchParams.get('q') ?? prev.search,
    }));
    setPage(1);
  }, [presetIntent, presetCategory, searchParams]);

  const debouncedSearch = useDebounce(filters.search, 200);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const min = filters.minPrice ? Number(filters.minPrice) : 0;
    const max = filters.maxPrice ? Number(filters.maxPrice) : Infinity;

    const result = properties.filter((p) => {
      if (p.listingStatus !== 'PUBLISHED') return false;
      if (featuredOnly && !p.isFeatured) return false;
      if (filters.intent !== 'ALL' && p.intent !== filters.intent) return false;
      if (filters.category !== 'ALL' && p.category !== filters.category) return false;
      if (filters.city !== 'ALL' && p.city !== filters.city) return false;
      if (filters.furnishing !== 'ALL' && p.furnishing !== filters.furnishing) return false;
      if (filters.bedrooms !== 'ALL' && p.bedrooms < Number(filters.bedrooms)) return false;
      if (filters.verifiedOnly && p.verificationStatus !== 'VERIFIED') return false;
      if (p.price < min || p.price > max) return false;
      if (
        q &&
        !`${p.title} ${p.locality} ${p.city} ${p.reraNumber ?? ''}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...result].sort((a, b) => {
      if (filters.sortBy === 'price_asc') return a.price - b.price;
      if (filters.sortBy === 'price_desc') return b.price - a.price;
      if (filters.sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      return Number(b.isFeatured) - Number(a.isFeatured);
    });
  }, [properties, debouncedSearch, filters, featuredOnly]);

  const pageSize = 9;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ label: title }]} />
      <PageHeader
        title={title}
        subtitle={`${subtitle} (${filtered.length} matching properties)`}
        actions={
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <Button
              size="sm"
              variant={view === 'grid' ? 'primary' : 'ghost'}
              onClick={() => setView('grid')}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-4 w-4" /> Grid
            </Button>
            <Button
              size="sm"
              variant={view === 'list' ? 'primary' : 'ghost'}
              onClick={() => setView('list')}
              aria-label="List view"
            >
              <List className="h-4 w-4" /> List
            </Button>
            <Button
              size="sm"
              variant={view === 'map' ? 'primary' : 'ghost'}
              onClick={() => setView('map')}
              aria-label="Map view"
            >
              <MapIcon className="h-4 w-4" /> Map
            </Button>
          </div>
        }
      />

      <PropertyFiltersBar
        filters={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        onReset={() => {
          setFilters({
            ...DEFAULT_PROPERTY_FILTERS,
            intent: presetIntent ?? 'ALL',
            category: presetCategory ?? 'ALL',
          });
          setPage(1);
        }}
      />

      {filtered.length === 0 ? (
        <EmptyState
          title="No properties match your filters"
          description="Try broadening your city, budget, or category filters to see more EstateHub listings."
          action={
            <Button
              variant="secondary"
              onClick={() =>
                setFilters({
                  ...DEFAULT_PROPERTY_FILTERS,
                  intent: presetIntent ?? 'ALL',
                  category: presetCategory ?? 'ALL',
                })
              }
            >
              Reset All Filters
            </Button>
          }
        />
      ) : view === 'map' ? (
        <PropertyMap properties={filtered} heightClass="h-[540px]" />
      ) : view === 'list' ? (
        <div className="space-y-4">
          {paginated.map((prop) => (
            <Card key={prop.id} className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <img
                src={prop.images[0]}
                alt={prop.title}
                className="h-40 w-full rounded-xl object-cover sm:w-64"
                onError={(e) => {
                  e.currentTarget.src = '/images/property-fallback.svg';
                }}
              />
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="gold">{prop.intent}</Badge>
                  <Badge variant="success">{prop.verificationStatus} (Demo)</Badge>
                </div>
                <Link
                  to={`/properties/${prop.id}`}
                  className="block font-display text-lg font-bold text-slate-900 hover:text-[#059669] dark:text-white"
                >
                  {prop.title}
                </Link>
                <p className="text-xs text-slate-500">
                  {prop.address} &bull; {formatArea(prop.builtUpArea, prop.areaUnit)}
                </p>
                <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                  {prop.description}
                </p>
              </div>
              <div className="flex flex-col items-end justify-between gap-2">
                <p className="font-display text-lg font-bold text-[#059669]">
                  {formatINR(prop.price, prop.intent)}
                </p>
                <Link to={`/properties/${prop.id}`}>
                  <Button size="sm" variant="primary">
                    View Details
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {paginated.map((prop) => (
              <PropertyCard key={prop.id} property={prop} />
            ))}
          </div>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
};
