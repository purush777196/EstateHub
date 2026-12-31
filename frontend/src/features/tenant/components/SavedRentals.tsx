import React, { useMemo, useState } from 'react';
import { Heart, MapPin, Search, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { PropertyCard } from '@/components/property';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
} from '@/components/ui';
import { ApplyRentalButton } from '@/features/tenant/components/ApplyRentalButton';
import { SaveRentalButton } from '@/features/tenant/components/SaveRentalButton';
import { useSavedRentals } from '@/features/tenant/hooks/useSavedRentals';
import { formatINR } from '@/utils';

export interface SavedRentalsProps {
  onBrowseRentals?: () => void;
}

export const SavedRentals: React.FC<SavedRentalsProps> = ({
  onBrowseRentals,
}) => {
  const {
    savedRentals,
    count,
    loading,
    error,
    removeSavedRental,
    refreshSavedRentals,
  } = useSavedRentals({ autoFetch: true });

  const [locationQuery, setLocationQuery] = useState('');

  const filtered = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    if (!q) return savedRentals;
    return savedRentals.filter((prop) =>
      `${prop.city} ${prop.locality} ${prop.address} ${prop.title}`
        .toLowerCase()
        .includes(q),
    );
  }, [locationQuery, savedRentals]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Saved Rentals (${count})`}
        subtitle="Shortlisted rental homes with live availability and monthly rent tracking."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="gold" className="gap-1.5 px-3 py-1">
              <Heart className="h-3.5 w-3.5 fill-current text-rose-500" />
              <span data-testid="saved-rentals-count">{count} Saved</span>
            </Badge>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <Input
                aria-label="Search saved rentals by location"
                placeholder="Search by city or locality..."
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
                className="w-64 pl-9"
              />
            </div>
          </div>
        }
      />

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading saved rentals">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : error ? (
        <ErrorState
          title="Saved Rentals Unavailable"
          message={error}
          onRetry={() => void refreshSavedRentals()}
        />
      ) : savedRentals.length === 0 ? (
        <EmptyState
          title="No saved rental properties"
          description="Tap the heart icon on any available rental property to shortlist and compare homes here."
          action={
            onBrowseRentals && (
              <Button variant="secondary" onClick={onBrowseRentals}>
                Browse Rental Homes
              </Button>
            )
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No saved rentals match that location"
          description="Try another city or locality keyword, or clear the search box."
          action={
            <Button variant="outline" onClick={() => setLocationQuery('')}>
              Clear Location Search
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((rental) => (
            <div key={rental.id} className="space-y-2">
              <PropertyCard
                property={rental}
                favouriteControl={<SaveRentalButton propertyId={rental.id} />}
              />
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="space-y-0.5">
                  <p className="font-bold text-[#059669]">
                    {formatINR(rental.price, 'RENT')}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] text-slate-500">
                    <MapPin className="h-3 w-3 text-[#D4AF37]" />
                    {rental.locality}, {rental.city}
                  </p>
                </div>
                <Badge variant={rental.isAvailable ? 'success' : 'warning'}>
                  {rental.isAvailable ? 'Available' : 'Unavailable'}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void removeSavedRental(rental.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove from Saved Rentals
                </Button>
                <ApplyRentalButton property={rental} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
