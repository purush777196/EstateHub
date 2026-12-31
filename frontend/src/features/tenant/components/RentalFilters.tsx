import React, { useEffect, useState } from 'react';
import { Filter, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import {
  countActiveRentalFilters,
  DEFAULT_RENTAL_FILTERS,
  RENTAL_AMENITY_OPTIONS,
  RENTAL_CITY_OPTIONS,
  RENTAL_TYPE_OPTIONS,
  validateRentalFilters,
  type RentalFilterValues,
  type RentalSortOption,
} from '@/features/tenant/services/rentalSearch.service';
import type { FurnishingType, PropertyCategory } from '@/types';
import { cn } from '@/utils';

export interface RentalFiltersProps {
  value: RentalFilterValues;
  onApply: (filters: RentalFilterValues) => void;
  onReset: () => void;
  disabled?: boolean;
}

export const RentalFilters: React.FC<RentalFiltersProps> = ({
  value,
  onApply,
  onReset,
  disabled = false,
}) => {
  const [draft, setDraft] = useState<RentalFilterValues>(value);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(value);
    setValidationError(null);
  }, [value]);

  const activeCount = countActiveRentalFilters(value);
  const draftCount = countActiveRentalFilters(draft);

  const toggleAmenity = (amenity: string) => {
    setValidationError(null);
    setDraft((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((a) => a !== amenity)
        : [...prev.amenities, amenity],
    }));
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateRentalFilters(draft);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    onApply({
      ...draft,
      locality: draft.locality.trim(),
      minRent: draft.minRent.trim(),
      maxRent: draft.maxRent.trim(),
    });
  };

  const handleReset = () => {
    setDraft(DEFAULT_RENTAL_FILTERS);
    setValidationError(null);
    onReset();
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#059669]" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Rental Discovery Filters
          </h3>
          {activeCount > 0 && <Badge variant="success">{activeCount} active</Badge>}
        </div>
        <span className="text-xs text-slate-500">
          Filter available published rental homes
        </span>
      </div>

      <form onSubmit={handleApply} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>City</span>
            <Select
              aria-label="Filter rentals by city"
              value={draft.city}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({ ...prev, city: e.target.value }));
              }}
            >
              <option value="ALL">All Cities</option>
              {RENTAL_CITY_OPTIONS.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Locality</span>
            <Input
              aria-label="Filter rentals by locality"
              placeholder="e.g. Indiranagar, Benz Circle"
              value={draft.locality}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({ ...prev, locality: e.target.value }));
              }}
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Min Monthly Rent (INR)</span>
            <Input
              type="number"
              min={0}
              aria-label="Min Monthly Rent (INR)"
              placeholder="e.g. 15000"
              value={draft.minRent}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({ ...prev, minRent: e.target.value }));
              }}
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Max Monthly Rent (INR)</span>
            <Input
              type="number"
              min={0}
              aria-label="Max Monthly Rent (INR)"
              placeholder="e.g. 50000"
              value={draft.maxRent}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({ ...prev, maxRent: e.target.value }));
              }}
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Property Type</span>
            <Select
              aria-label="Filter rentals by property type"
              value={draft.propertyType}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({
                  ...prev,
                  propertyType: e.target.value as PropertyCategory | 'ALL',
                }));
              }}
            >
              <option value="ALL">All Property Types</option>
              {RENTAL_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Bedrooms</span>
            <Select
              aria-label="Filter rentals by bedrooms"
              value={draft.bedrooms}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({ ...prev, bedrooms: e.target.value }));
              }}
            >
              <option value="ALL">Any Bedrooms</option>
              <option value="1">1+ BHK</option>
              <option value="2">2+ BHK</option>
              <option value="3">3+ BHK</option>
              <option value="4">4+ BHK</option>
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Furnishing</span>
            <Select
              aria-label="Filter rentals by furnishing"
              value={draft.furnishing}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({
                  ...prev,
                  furnishing: e.target.value as FurnishingType | 'ALL',
                }));
              }}
            >
              <option value="ALL">Any Furnishing</option>
              <option value="FURNISHED">Furnished</option>
              <option value="SEMI_FURNISHED">Semi-Furnished</option>
              <option value="UNFURNISHED">Unfurnished</option>
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Sort By</span>
            <Select
              aria-label="Sort rentals"
              value={draft.sortBy}
              disabled={disabled}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  sortBy: e.target.value as RentalSortOption,
                }))
              }
            >
              <option value="newest">Recently Added</option>
              <option value="rent_asc">Rent: Low to High</option>
              <option value="rent_desc">Rent: High to Low</option>
            </Select>
          </label>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Amenities {draft.amenities.length > 0 ? `(${draft.amenities.length} selected)` : ''}
          </legend>
          <div className="flex flex-wrap gap-2">
            {RENTAL_AMENITY_OPTIONS.map((amenity) => {
              const checked = draft.amenities.includes(amenity);
              return (
                <label
                  key={amenity}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    checked
                      ? 'border-[#059669] bg-emerald-50 text-[#059669] dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300',
                    disabled && 'pointer-events-none opacity-50',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleAmenity(amenity)}
                    className="sr-only"
                  />
                  <span>{amenity}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {validationError && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            {validationError}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={disabled || (activeCount === 0 && draftCount === 0)}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
          </Button>
          <Button type="submit" variant="secondary" size="sm" disabled={disabled}>
            <Filter className="h-3.5 w-3.5" /> Apply Filters
          </Button>
        </div>
      </form>
    </Card>
  );
};
