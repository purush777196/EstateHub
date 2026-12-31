import { ALL_AMENITIES, CATEGORY_LABELS, SUPPORTED_CITIES } from '@/constants';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { mapBackendPropertyToUi, type BackendPropertyRecord } from '@/services';
import { usePropertyStore } from '@/store/propertyStore';
import type { FurnishingType, Property, PropertyCategory } from '@/types';

export type RentalSortOption = 'newest' | 'rent_asc' | 'rent_desc';

export interface RentalFilterValues {
  q: string;
  city: string;
  locality: string;
  minRent: string;
  maxRent: string;
  propertyType: PropertyCategory | 'ALL';
  bedrooms: string;
  furnishing: FurnishingType | 'ALL';
  amenities: string[];
  sortBy: RentalSortOption;
}

export const DEFAULT_RENTAL_FILTERS: RentalFilterValues = {
  q: '',
  city: 'ALL',
  locality: '',
  minRent: '',
  maxRent: '',
  propertyType: 'ALL',
  bedrooms: 'ALL',
  furnishing: 'ALL',
  amenities: [],
  sortBy: 'newest',
};

export const RENTAL_CITY_OPTIONS = SUPPORTED_CITIES.map((c) => c.city);
export const RENTAL_TYPE_OPTIONS = Object.entries(CATEGORY_LABELS).map(
  ([value, label]) => ({ value: value as PropertyCategory, label }),
);
export const RENTAL_AMENITY_OPTIONS = ALL_AMENITIES;

function parseOptionalNumber(raw: string | number | undefined): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function validateRentalFilters(filters: RentalFilterValues): string | null {
  const minRent = parseOptionalNumber(filters.minRent);
  const maxRent = parseOptionalNumber(filters.maxRent);

  if (minRent !== undefined && (Number.isNaN(minRent) || minRent < 0)) {
    return 'Minimum monthly rent must be a non-negative number.';
  }
  if (maxRent !== undefined && (Number.isNaN(maxRent) || maxRent < 0)) {
    return 'Maximum monthly rent must be a non-negative number.';
  }
  if (minRent !== undefined && maxRent !== undefined && maxRent < minRent) {
    return 'Maximum monthly rent must be greater than or equal to minimum monthly rent.';
  }

  return null;
}

export function countActiveRentalFilters(filters: RentalFilterValues): number {
  let count = 0;
  if (filters.q.trim()) count += 1;
  if (filters.city !== 'ALL') count += 1;
  if (filters.locality.trim()) count += 1;
  if (filters.minRent.trim() || filters.maxRent.trim()) count += 1;
  if (filters.propertyType !== 'ALL') count += 1;
  if (filters.bedrooms !== 'ALL') count += 1;
  if (filters.furnishing !== 'ALL') count += 1;
  if (filters.amenities.length > 0) count += 1;
  return count;
}

export interface SearchRentalsParams extends Partial<RentalFilterValues> {
  page?: number;
  limit?: number;
}

export function buildRentalSearchQueryParams(
  params: SearchRentalsParams,
): URLSearchParams {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? 9)));

  const qs = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    sortBy: params.sortBy ?? 'newest',
  });

  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.city && params.city !== 'ALL') qs.set('city', params.city);
  if (params.locality?.trim()) qs.set('locality', params.locality.trim());
  if (params.minRent?.trim()) qs.set('minRent', params.minRent.trim());
  if (params.maxRent?.trim()) qs.set('maxRent', params.maxRent.trim());
  if (params.propertyType && params.propertyType !== 'ALL') {
    qs.set('propertyType', params.propertyType);
  }
  if (params.bedrooms && params.bedrooms !== 'ALL') {
    qs.set('bedrooms', params.bedrooms);
  }
  if (params.furnishing && params.furnishing !== 'ALL') {
    qs.set('furnishing', params.furnishing);
  }
  if (params.amenities && params.amenities.length > 0) {
    qs.set('amenities', params.amenities.join(','));
  }

  return qs;
}

export const rentalSearchService = {
  async searchRentals(
    params: SearchRentalsParams = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<Property[]>> {
    const page = Math.max(1, Math.floor(params.page ?? 1));
    const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? 9)));

    if (!useMock) {
      const qs = buildRentalSearchQueryParams({ ...params, page, limit });
      const res = await backendApiClient.get<BackendPropertyRecord[]>(
        `/tenant/rentals?${qs.toString()}`,
        { bypassMockGuard: true },
      );

      if (!res.success || !res.data) {
        return {
          success: false,
          statusCode: res.statusCode,
          error: res.error,
          errors: res.errors,
          source: 'API',
        };
      }

      return {
        success: true,
        data: res.data.map(mapBackendPropertyToUi),
        pagination: res.pagination ?? {
          page,
          limit,
          total: res.data.length,
          totalPages: res.data.length === 0 ? 0 : 1,
        },
        source: 'API',
      };
    }

    const qLower = (params.q ?? '').trim().toLowerCase();
    const cityFilter = params.city && params.city !== 'ALL' ? params.city.toLowerCase() : '';
    const localityFilter = (params.locality ?? '').trim().toLowerCase();
    const minRent = parseOptionalNumber(params.minRent);
    const maxRent = parseOptionalNumber(params.maxRent);
    const minBedrooms =
      params.bedrooms && params.bedrooms !== 'ALL' ? Number(params.bedrooms) : undefined;
    const requiredAmenities = (params.amenities ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean);

    const matching = usePropertyStore
      .getState()
      .properties.filter((p) => {
        // Strictly published & available rental properties only
        if (p.listingStatus !== 'PUBLISHED' || p.intent !== 'RENT') return false;
        if (
          qLower &&
          !`${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(qLower)
        ) {
          return false;
        }
        if (cityFilter && p.city.toLowerCase() !== cityFilter) return false;
        if (localityFilter && !p.locality.toLowerCase().includes(localityFilter)) {
          return false;
        }
        if (params.propertyType && params.propertyType !== 'ALL' && p.category !== params.propertyType) {
          return false;
        }
        if (minRent !== undefined && !Number.isNaN(minRent) && p.price < minRent) {
          return false;
        }
        if (maxRent !== undefined && !Number.isNaN(maxRent) && p.price > maxRent) {
          return false;
        }
        if (minBedrooms !== undefined && p.bedrooms < minBedrooms) {
          return false;
        }
        if (params.furnishing && params.furnishing !== 'ALL' && p.furnishing !== params.furnishing) {
          return false;
        }
        if (requiredAmenities.length > 0) {
          const propAmenities = p.amenities.map((a) => a.toLowerCase());
          const hasAll = requiredAmenities.every((req) =>
            propAmenities.some((existing) => existing === req || existing.includes(req)),
          );
          if (!hasAll) return false;
        }
        return true;
      });

    const sorted = [...matching].sort((a, b) => {
      if (params.sortBy === 'rent_asc') return a.price - b.price;
      if (params.sortBy === 'rent_desc') return b.price - a.price;
      return b.createdAt.localeCompare(a.createdAt);
    });

    const total = sorted.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const items = sorted.slice(start, start + limit);

    return {
      success: true,
      data: items,
      pagination: { page, limit, total, totalPages },
      source: 'MOCK',
    };
  },

  async getRentalById(
    id: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<Property>> {
    if (!useMock) {
      const res = await backendApiClient.get<BackendPropertyRecord>(
        `/tenant/rentals/${encodeURIComponent(id)}`,
        { bypassMockGuard: true },
      );
      if (!res.success || !res.data) {
        return {
          success: false,
          statusCode: res.statusCode,
          error: res.error,
          errors: res.errors,
          source: 'API',
        };
      }
      return {
        success: true,
        data: mapBackendPropertyToUi(res.data),
        source: 'API',
      };
    }

    const found = usePropertyStore
      .getState()
      .properties.find(
        (p) => p.id === id && p.listingStatus === 'PUBLISHED' && p.intent === 'RENT',
      );
    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Available rental property not found',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      data: found,
      source: 'MOCK',
    };
  },
};
