import { ALL_AMENITIES, CATEGORY_LABELS, SUPPORTED_CITIES } from '@/constants';
import type { Property, PropertyCategory } from '@/types';

export interface BuyerPropertyFilterValues {
  location: string;
  propertyType: PropertyCategory | 'ALL';
  minPrice: string;
  maxPrice: string;
  minArea: string;
  maxArea: string;
  amenities: string[];
}

export const DEFAULT_BUYER_PROPERTY_FILTERS: BuyerPropertyFilterValues = {
  location: '',
  propertyType: 'ALL',
  minPrice: '',
  maxPrice: '',
  minArea: '',
  maxArea: '',
  amenities: [],
};

export const BUYER_LOCATION_SUGGESTIONS = SUPPORTED_CITIES.map((item) => item.city);

export const BUYER_PROPERTY_TYPE_OPTIONS = Object.entries(CATEGORY_LABELS).map(
  ([value, label]) => ({
    value: value as PropertyCategory,
    label,
  }),
);

export const BUYER_AMENITY_OPTIONS = ALL_AMENITIES;

function parseOptionalNumber(raw: string | number | undefined): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function validateBuyerPropertyFilters(
  filters: BuyerPropertyFilterValues,
): string | null {
  const minPrice = parseOptionalNumber(filters.minPrice);
  const maxPrice = parseOptionalNumber(filters.maxPrice);
  const minArea = parseOptionalNumber(filters.minArea);
  const maxArea = parseOptionalNumber(filters.maxArea);

  if (minPrice !== undefined && (Number.isNaN(minPrice) || minPrice < 0)) {
    return 'Minimum price must be a non-negative number.';
  }
  if (maxPrice !== undefined && (Number.isNaN(maxPrice) || maxPrice < 0)) {
    return 'Maximum price must be a non-negative number.';
  }
  if (minPrice !== undefined && maxPrice !== undefined && maxPrice < minPrice) {
    return 'Maximum price must be greater than or equal to minimum price.';
  }

  if (minArea !== undefined && (Number.isNaN(minArea) || minArea < 0)) {
    return 'Minimum area must be a non-negative number.';
  }
  if (maxArea !== undefined && (Number.isNaN(maxArea) || maxArea < 0)) {
    return 'Maximum area must be a non-negative number.';
  }
  if (minArea !== undefined && maxArea !== undefined && maxArea < minArea) {
    return 'Maximum area must be greater than or equal to minimum area.';
  }

  return null;
}

export function countActiveBuyerFilters(filters: BuyerPropertyFilterValues): number {
  let count = 0;
  if (filters.location.trim() && filters.location.trim().toUpperCase() !== 'ALL') count += 1;
  if (filters.propertyType !== 'ALL') count += 1;
  if (filters.minPrice.trim() || filters.maxPrice.trim()) count += 1;
  if (filters.minArea.trim() || filters.maxArea.trim()) count += 1;
  if (filters.amenities.length > 0) count += 1;
  return count;
}

export function hasActiveBuyerFilters(filters: BuyerPropertyFilterValues): boolean {
  return countActiveBuyerFilters(filters) > 0;
}

export interface PropertySearchQueryInput {
  q?: string;
  page: number;
  limit: number;
  location?: string;
  propertyType?: PropertyCategory | 'ALL';
  minPrice?: number | string;
  maxPrice?: number | string;
  minArea?: number | string;
  maxArea?: number | string;
  amenities?: string[];
}

export function buildPropertySearchQueryParams(
  input: PropertySearchQueryInput,
): URLSearchParams {
  const qs = new URLSearchParams({
    q: (input.q ?? '').trim(),
    page: String(input.page),
    limit: String(input.limit),
  });

  const location = (input.location ?? '').trim();
  if (location && location.toUpperCase() !== 'ALL') {
    qs.set('location', location);
  }

  if (input.propertyType && input.propertyType !== 'ALL') {
    qs.set('propertyType', input.propertyType);
  }

  const minPrice = parseOptionalNumber(input.minPrice);
  const maxPrice = parseOptionalNumber(input.maxPrice);
  const minArea = parseOptionalNumber(input.minArea);
  const maxArea = parseOptionalNumber(input.maxArea);

  if (minPrice !== undefined && !Number.isNaN(minPrice)) {
    qs.set('minPrice', String(minPrice));
  }
  if (maxPrice !== undefined && !Number.isNaN(maxPrice)) {
    qs.set('maxPrice', String(maxPrice));
  }
  if (minArea !== undefined && !Number.isNaN(minArea)) {
    qs.set('minArea', String(minArea));
  }
  if (maxArea !== undefined && !Number.isNaN(maxArea)) {
    qs.set('maxArea', String(maxArea));
  }

  const cleanedAmenities = (input.amenities ?? [])
    .map((item) => item.trim())
    .filter(Boolean);
  if (cleanedAmenities.length > 0) {
    qs.set('amenities', cleanedAmenities.join(','));
  }

  return qs;
}

export function matchesBuyerPropertyFilters(
  property: Property,
  filters: Partial<PropertySearchQueryInput>,
): boolean {
  const location = (filters.location ?? '').trim().toLowerCase();
  if (location && location !== 'all') {
    const locationText = `${property.city} ${property.locality} ${property.address}`.toLowerCase();
    if (!locationText.includes(location)) {
      return false;
    }
  }

  if (filters.propertyType && filters.propertyType !== 'ALL') {
    if (property.category !== filters.propertyType) {
      return false;
    }
  }

  const minPrice = parseOptionalNumber(filters.minPrice);
  const maxPrice = parseOptionalNumber(filters.maxPrice);
  if (minPrice !== undefined && !Number.isNaN(minPrice) && property.price < minPrice) {
    return false;
  }
  if (maxPrice !== undefined && !Number.isNaN(maxPrice) && property.price > maxPrice) {
    return false;
  }

  const minArea = parseOptionalNumber(filters.minArea);
  const maxArea = parseOptionalNumber(filters.maxArea);
  if (minArea !== undefined && !Number.isNaN(minArea) && property.builtUpArea < minArea) {
    return false;
  }
  if (maxArea !== undefined && !Number.isNaN(maxArea) && property.builtUpArea > maxArea) {
    return false;
  }

  const requiredAmenities = (filters.amenities ?? [])
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (requiredAmenities.length > 0) {
    const propertyAmenities = property.amenities.map((item) => item.toLowerCase());
    const hasAll = requiredAmenities.every((required) =>
      propertyAmenities.some(
        (existing) => existing === required || existing.includes(required),
      ),
    );
    if (!hasAll) {
      return false;
    }
  }

  return true;
}
