import React, { useEffect, useId, useState } from 'react';
import { Filter, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import {
  BUYER_AMENITY_OPTIONS,
  BUYER_LOCATION_SUGGESTIONS,
  BUYER_PROPERTY_TYPE_OPTIONS,
  countActiveBuyerFilters,
  DEFAULT_BUYER_PROPERTY_FILTERS,
  validateBuyerPropertyFilters,
  type BuyerPropertyFilterValues,
} from '@/features/buyer/utils/propertyFilterUtils';
import type { PropertyCategory } from '@/types';
import { cn } from '@/utils';

export interface BuyerPropertyFiltersProps {
  value: BuyerPropertyFilterValues;
  onApply: (filters: BuyerPropertyFilterValues) => void;
  onReset: () => void;
  disabled?: boolean;
  className?: string;
}

export const BuyerPropertyFilters: React.FC<BuyerPropertyFiltersProps> = ({
  value,
  onApply,
  onReset,
  disabled = false,
  className,
}) => {
  const [draft, setDraft] = useState<BuyerPropertyFilterValues>(value);
  const [validationError, setValidationError] = useState<string | null>(null);
  const datalistId = useId();

  useEffect(() => {
    setDraft(value);
    setValidationError(null);
  }, [value]);

  const activeCount = countActiveBuyerFilters(value);
  const draftCount = countActiveBuyerFilters(draft);

  const toggleAmenity = (amenity: string) => {
    setValidationError(null);
    setDraft((prev) => {
      const exists = prev.amenities.includes(amenity);
      return {
        ...prev,
        amenities: exists
          ? prev.amenities.filter((item) => item !== amenity)
          : [...prev.amenities, amenity],
      };
    });
  };

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateBuyerPropertyFilters(draft);
    if (error) {
      setValidationError(error);
      return;
    }
    setValidationError(null);
    onApply({
      ...draft,
      location: draft.location.trim(),
      minPrice: draft.minPrice.trim(),
      maxPrice: draft.maxPrice.trim(),
      minArea: draft.minArea.trim(),
      maxArea: draft.maxArea.trim(),
    });
  };

  const handleReset = () => {
    setDraft(DEFAULT_BUYER_PROPERTY_FILTERS);
    setValidationError(null);
    onReset();
  };

  return (
    <Card className={cn('space-y-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#059669]" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Advanced Property Filters
          </h3>
          {activeCount > 0 && (
            <Badge variant="success">{activeCount} active</Badge>
          )}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Refine sale listings by location, type, price, area, and amenities
        </span>
      </div>

      <form onSubmit={handleApply} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Location</span>
            <Input
              list={datalistId}
              placeholder="City or locality (e.g. Hyderabad)"
              value={draft.location}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({ ...prev, location: e.target.value }));
              }}
            />
            <datalist id={datalistId}>
              {BUYER_LOCATION_SUGGESTIONS.map((city) => (
                <option key={city} value={city} />
              ))}
            </datalist>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Property Type</span>
            <Select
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
              {BUYER_PROPERTY_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Min Price (INR)</span>
              <Input
                type="number"
                min={0}
                placeholder="e.g. 5000000"
                value={draft.minPrice}
                disabled={disabled}
                onChange={(e) => {
                  setValidationError(null);
                  setDraft((prev) => ({ ...prev, minPrice: e.target.value }));
                }}
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Max Price (INR)</span>
              <Input
                type="number"
                min={0}
                placeholder="e.g. 20000000"
                value={draft.maxPrice}
                disabled={disabled}
                onChange={(e) => {
                  setValidationError(null);
                  setDraft((prev) => ({ ...prev, maxPrice: e.target.value }));
                }}
              />
            </label>
          </div>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Min Area (sq.ft)</span>
            <Input
              type="number"
              min={0}
              placeholder="e.g. 1000"
              value={draft.minArea}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({ ...prev, minArea: e.target.value }));
              }}
            />
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Max Area (sq.ft)</span>
            <Input
              type="number"
              min={0}
              placeholder="e.g. 3500"
              value={draft.maxArea}
              disabled={disabled}
              onChange={(e) => {
                setValidationError(null);
                setDraft((prev) => ({ ...prev, maxArea: e.target.value }));
              }}
            />
          </label>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Amenities {draft.amenities.length > 0 ? `(${draft.amenities.length} selected)` : ''}
          </legend>
          <div className="flex flex-wrap gap-2">
            {BUYER_AMENITY_OPTIONS.map((amenity) => {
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

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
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
