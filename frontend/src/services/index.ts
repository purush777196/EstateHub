import { aiApiClient, backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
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
