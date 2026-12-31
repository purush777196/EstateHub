import React, { useState } from 'react';
import { BedDouble, Eye, MapPin, Maximize2, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader, SafeImage } from '@/components/common';
import { PropertyCard } from '@/components/property';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Pagination,
  Skeleton,
} from '@/components/ui';
import { CATEGORY_LABELS } from '@/constants';
import { ApplyRentalButton } from '@/features/tenant/components/ApplyRentalButton';
import { RentalFilters } from '@/features/tenant/components/RentalFilters';
import { SaveRentalButton } from '@/features/tenant/components/SaveRentalButton';
import { useRentalSearch } from '@/features/tenant/hooks/useRentalSearch';
import { formatArea, formatINR } from '@/utils';

export const RentalDiscovery: React.FC<{ pageSize?: number }> = ({ pageSize = 9 }) => {
  const {
    filters,
    setPage,
    items,
    pagination,
    loading,
    error,
    selectedRental,
    detailLoading,
    applyFilters,
    updateKeyword,
    resetFilters,
    openRentalDetails,
    closeRentalDetails,
    retry,
  } = useRentalSearch(pageSize);

  const [searchText, setSearchText] = useState(filters.q);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateKeyword(searchText.trim());
  };

  const handleResetAll = () => {
    setSearchText('');
    resetFilters();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discover Rental Homes"
        subtitle="Search published, available rental homes by city, locality, monthly rent, and amenities."
      />

      <Card>
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search rentals by city, locality, or title"
              placeholder="Search rentals by city, locality, or title..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" variant="secondary">
              <Search className="h-4 w-4" /> Search Rentals
            </Button>
            {(searchText || filters.q) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearchText('');
                  updateKeyword('');
                }}
              >
                <X className="h-4 w-4" /> Clear
              </Button>
            )}
          </div>
        </form>
        <p className="mt-2 text-xs text-slate-500">
          Showing {items.length} of {pagination.total} available rental properties
        </p>
      </Card>

      <RentalFilters
        value={filters}
        onApply={applyFilters}
        onReset={handleResetAll}
        disabled={loading}
      />

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading rental properties">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : error ? (
        <ErrorState
          title="Rental Discovery Unavailable"
          message={error}
          onRetry={retry}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No available rental properties match your filters"
          description="Try adjusting your city, monthly rent range, bedroom count, or amenities."
          action={
            <Button variant="secondary" onClick={handleResetAll}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((prop) => (
              <div key={prop.id} className="space-y-2">
                <PropertyCard
                  property={prop}
                  favouriteControl={<SaveRentalButton propertyId={prop.id} />}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void openRentalDetails(prop.id)}
                  >
                    <Eye className="h-3.5 w-3.5" /> View Rental Details
                  </Button>
                  <ApplyRentalButton property={prop} />
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal
        open={Boolean(selectedRental)}
        onClose={closeRentalDetails}
        title={selectedRental?.title ?? 'Rental Property Details'}
        maxWidth="max-w-2xl"
      >
        {detailLoading ? (
          <Skeleton className="h-52" />
        ) : (
          selectedRental && (
            <div className="space-y-4">
              <SafeImage
                src={selectedRental.images[0]}
                alt={selectedRental.title}
                className="h-56 w-full rounded-xl object-cover"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="info">RENT</Badge>
                  <Badge variant="gold">{CATEGORY_LABELS[selectedRental.category]}</Badge>
                  <Badge>{selectedRental.furnishing.replace(/_/g, ' ')}</Badge>
                </div>
                <p className="font-display text-xl font-bold text-[#059669]">
                  {formatINR(selectedRental.price, 'RENT')}
                </p>
              </div>

              <p className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <MapPin className="h-4 w-4 text-[#D4AF37]" />
                {selectedRental.locality}, {selectedRental.city} &mdash; {selectedRental.address}
              </p>

              <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <BedDouble className="h-4 w-4 text-[#059669]" />
                  {selectedRental.bedrooms} Bedrooms
                </span>
                <span className="inline-flex items-center gap-1">
                  <Maximize2 className="h-4 w-4 text-[#059669]" />
                  {formatArea(selectedRental.builtUpArea, selectedRental.areaUnit)}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {selectedRental.description}
              </p>

              {selectedRental.amenities.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedRental.amenities.map((am) => (
                    <Badge key={am}>{am}</Badge>
                  ))}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <Link to={`/properties/${selectedRental.id}`}>
                  <Button variant="secondary" size="sm">
                    Open Full Property Page &rarr;
                  </Button>
                </Link>
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
};
