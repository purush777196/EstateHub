import { aiApiClient, backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import {
  buildPropertySearchQueryParams,
  matchesBuyerPropertyFilters,
} from '@/features/buyer/utils/propertyFilterUtils';
import { usePropertyStore } from '@/store/propertyStore';
import { useAuthStore } from '@/store/authStore';
import type { Property, PropertyCategory } from '@/types';

export interface BackendHealthData {
  status: string;
  service: string;
  timestamp: string;
}

export interface BackendReadinessData {
  status: string;
  database: string;
  timestamp: string;
}

export const healthService = {
  async checkHealth(): Promise<ApiResponse<BackendHealthData>> {
    return backendApiClient.get<BackendHealthData>('/health', {
      bypassMockGuard: true,
      timeoutMs: 3000,
    });
  },

  async checkReadiness(): Promise<ApiResponse<BackendReadinessData>> {
    return backendApiClient.get<BackendReadinessData>('/ready', {
      bypassMockGuard: true,
      timeoutMs: 3000,
    });
  },
};

export interface ValuationInput {
  city: string;
  category: PropertyCategory;
  areaSqFt: number;
  bedrooms: number;
  bathrooms: number;
  propertyAgeYears: number;
  furnishing: 'UNFURNISHED' | 'SEMI_FURNISHED' | 'FURNISHED';
  amenitiesCount: number;
}

export interface ValuationResult {
  estimatedPrice: number;
  minEstimate: number;
  maxEstimate: number;
  pricePerSqFt: number;
  explanation: string[];
  disclaimer: string;
}

const CITY_BASE_PSF: Record<string, number> = {
  Mumbai: 19500,
  Delhi: 14200,
  Bengaluru: 9800,
  Hyderabad: 8400,
  Chennai: 7900,
  Pune: 7600,
  Visakhapatnam: 6200,
  Vijayawada: 5600,
  Amaravati: 5400,
  Guntur: 4500,
};

export interface PropertySearchParams {
  q?: string;
  page?: number;
  limit?: number;
  location?: string;
  propertyType?: PropertyCategory | 'ALL';
  minPrice?: number | string;
  maxPrice?: number | string;
  minArea?: number | string;
  maxArea?: number | string;
  amenities?: string[];
}

export interface BackendPropertyRecord {
  id: string;
  title: string;
  slug: string;
  description: string;
  listingType: 'SALE' | 'RENT';
  category: string;
  status: string;
  price: number | string;
  negotiable?: boolean;
  builtUpArea: number | string;
  carpetArea?: number | string | null;
  areaUnit?: string;
  bedrooms?: number;
  bathrooms?: number;
  balconies?: number;
  floorNumber?: number | null;
  totalFloors?: number | null;
  parkingSpaces?: number;
  furnishing?: string | null;
  constructionStatus?: string | null;
  propertyAgeYears?: number | null;
  facing?: string | null;
  reraNumber?: string | null;
  addressLine?: string;
  isFeatured?: boolean;
  isVerified?: boolean;
  viewsCount?: number;
  ownerId?: string;
  createdAt?: string;
  updatedAt?: string;
  location?: {
    city?: string;
    locality?: string;
    latitude?: number | string | null;
    longitude?: number | string | null;
  };
  images?: { url: string }[];
  amenities?: { amenity?: { name?: string } }[];
}

function mapBackendCategory(cat: string): PropertyCategory {
  if (cat === 'OFFICE' || cat === 'COMMERCIAL') return 'OFFICE_SPACE';
  return cat as PropertyCategory;
}

export function mapBackendPropertyToUi(item: BackendPropertyRecord): Property {
  const images = item.images?.map((img) => img.url).filter(Boolean) ?? [];
  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    description: item.description,
    intent: item.listingType === 'RENT' ? 'RENT' : 'BUY',
    category: mapBackendCategory(item.category),
    price: Number(item.price),
    negotiable: item.negotiable ?? true,
    priceHistory: [],
    city: item.location?.city ?? '',
    locality: item.location?.locality ?? '',
    address: item.addressLine ?? '',
    lat: Number(item.location?.latitude ?? 16.5062),
    lng: Number(item.location?.longitude ?? 80.648),
    builtUpArea: Number(item.builtUpArea),
    carpetArea: Number(item.carpetArea ?? item.builtUpArea),
    areaUnit: (item.areaUnit as Property['areaUnit']) || 'SQ_FT',
    bedrooms: item.bedrooms ?? 0,
    bathrooms: item.bathrooms ?? 1,
    balconies: item.balconies ?? 0,
    floorNumber: item.floorNumber ?? 0,
    totalFloors: item.totalFloors ?? 1,
    parkingSpaces: item.parkingSpaces ?? 0,
    furnishing: (item.furnishing as Property['furnishing']) || 'SEMI_FURNISHED',
    constructionStatus: (item.constructionStatus as Property['constructionStatus']) || 'READY_TO_MOVE',
    propertyAgeYears: item.propertyAgeYears ?? 0,
    facing: (item.facing as Property['facing']) || 'East',
    amenities:
      item.amenities
        ?.map((entry) => entry.amenity?.name)
        .filter((name): name is string => Boolean(name)) ?? [],
    nearbyAmenities: [],
    images: images.length > 0 ? images : ['/images/property-fallback.svg'],
    floorPlanUrl: '/images/floorplan-fallback.svg',
    ownerId: item.ownerId ?? 'owner',
    ownerName: 'Verified Seller',
    reraNumber: item.reraNumber ?? undefined,
    verificationStatus: item.isVerified ? 'VERIFIED' : 'PENDING',
    listingStatus: (item.status as Property['listingStatus']) || 'PUBLISHED',
    isFeatured: item.isFeatured ?? false,
    isLuxury: Number(item.price) >= 15000000,
    isTrending: false,
    viewsCount: item.viewsCount ?? 0,
    createdAt: item.createdAt ?? '',
    updatedAt: item.updatedAt ?? '',
  };
}

export const propertyService = {
  async listPublished(): Promise<ApiResponse<Property[]>> {
    if (!ENV_CONFIG.useMockApi) {
      return backendApiClient.get<Property[]>('/properties?status=PUBLISHED');
    }
    const items = usePropertyStore
      .getState()
      .properties.filter((p) => p.listingStatus === 'PUBLISHED');
    return { success: true, data: items, source: 'MOCK' };
  },

  async getPropertyById(
    id: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<Property>> {
    if (!useMock) {
      const res = await backendApiClient.get<BackendPropertyRecord>(
        `/properties/${encodeURIComponent(id)}`,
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

    const found = usePropertyStore.getState().properties.find((p) => p.id === id);
    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Property not found',
        source: 'MOCK',
      };
    }
    return { success: true, data: found, source: 'MOCK' };
  },

  async searchSaleProperties(
    params: PropertySearchParams = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<Property[]>> {
    const q = (params.q ?? '').trim();
    const page = Math.max(1, Math.floor(params.page ?? 1));
    const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? 10)));

    if (!useMock) {
      const qs = buildPropertySearchQueryParams({
        ...params,
        q,
        page,
        limit,
      });
      const res = await backendApiClient.get<BackendPropertyRecord[]>(
        `/properties/search?${qs.toString()}`,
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

    const qLower = q.toLowerCase();
    const allMatching = usePropertyStore
      .getState()
      .properties.filter((p) => {
        if (p.listingStatus !== 'PUBLISHED' || p.intent !== 'BUY') return false;
        if (
          qLower &&
          !p.title.toLowerCase().includes(qLower) &&
          !p.city.toLowerCase().includes(qLower) &&
          !p.locality.toLowerCase().includes(qLower)
        ) {
          return false;
        }
        return matchesBuyerPropertyFilters(p, params);
      });

    const total = allMatching.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
    const start = (page - 1) * limit;
    const items = allMatching.slice(start, start + limit);

    return {
      success: true,
      data: items,
      pagination: { page, limit, total, totalPages },
      source: 'MOCK',
    };
  },
};

export const userService = {
  async listDemoUsers() {
    if (!ENV_CONFIG.useMockApi) {
      return backendApiClient.get('/users');
    }
    return { success: true, data: useAuthStore.getState().users, source: 'MOCK' as const };
  },
};

export const analyticsService = {
  async estimatePropertyValuation(input: ValuationInput): Promise<ApiResponse<ValuationResult>> {
    if (!ENV_CONFIG.useMockApi) {
      return aiApiClient.request<ValuationResult>('/v1/valuation/estimate', {
        method: 'POST',
        body: JSON.stringify(input),
      });
    }

    const basePsf = CITY_BASE_PSF[input.city] ?? 6000;
    const categoryMultiplier: Record<PropertyCategory, number> = {
      APARTMENT: 1,
      INDEPENDENT_HOUSE: 1.15,
      VILLA: 1.45,
      RESIDENTIAL_PLOT: 0.85,
      AGRICULTURAL_LAND: 0.35,
      OFFICE_SPACE: 1.3,
      WAREHOUSE: 0.72,
    };

    const furnishingBonus =
      input.furnishing === 'FURNISHED' ? 1.12 : input.furnishing === 'SEMI_FURNISHED' ? 1.05 : 1;
    const ageDiscount = Math.max(0.78, 1 - input.propertyAgeYears * 0.015);
    const amenityBonus = 1 + Math.min(input.amenitiesCount, 10) * 0.012;
    const bhkBonus = 1 + Math.min(input.bedrooms, 5) * 0.025;

    const effectivePsf = Math.round(
      basePsf * categoryMultiplier[input.category] * furnishingBonus * ageDiscount * amenityBonus * bhkBonus,
    );
    const estimatedPrice = Math.round(effectivePsf * input.areaSqFt);
    const minEstimate = Math.round(estimatedPrice * 0.92);
    const maxEstimate = Math.round(estimatedPrice * 1.08);

    return {
      success: true,
      source: 'MOCK',
      data: {
        estimatedPrice,
        minEstimate,
        maxEstimate,
        pricePerSqFt: effectivePsf,
        explanation: [
          `Baseline city rate for ${input.city}: Rs. ${basePsf.toLocaleString('en-IN')}/sq.ft.`,
          `Category factor (${input.category.replace('_', ' ')}): x${categoryMultiplier[input.category]}`,
          `Furnishing & amenities adjustment: x${(furnishingBonus * amenityBonus).toFixed(2)}`,
          `Age adjustment (${input.propertyAgeYears} yrs): x${ageDiscount.toFixed(2)}`,
        ],
        disclaimer:
          'Deterministic demo estimate generated client-side. Not a real ML valuation or certified appraisal.',
      },
    };
  },
};
