import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';

export type AudienceInterestCategory = 'BUYER' | 'TENANT' | 'BOTH';

export const AUDIENCE_INTEREST_OPTIONS: Array<{
  value: AudienceInterestCategory;
  label: string;
}> = [
  { value: 'BUYER', label: 'Buyers Only' },
  { value: 'TENANT', label: 'Tenants Only' },
  { value: 'BOTH', label: 'Buyers & Tenants' },
];

export const SEGMENT_PROPERTY_TYPES = [
  { value: 'APARTMENT', label: 'Apartment' },
  { value: 'VILLA', label: 'Villa' },
  { value: 'INDEPENDENT_HOUSE', label: 'Independent House' },
  { value: 'RESIDENTIAL_PLOT', label: 'Residential Plot' },
  { value: 'COMMERCIAL', label: 'Commercial' },
  { value: 'OFFICE', label: 'Office Space' },
  { value: 'WAREHOUSE', label: 'Warehouse' },
  { value: 'AGRICULTURAL_LAND', label: 'Agricultural Land' },
] as const;

export type SegmentPropertyType = (typeof SEGMENT_PROPERTY_TYPES)[number]['value'];

export interface AudienceSegment {
  id: string;
  name: string;
  description: string;
  preferredLocations: string[];
  preferredPropertyTypes: SegmentPropertyType[];
  budgetMin: number | null;
  budgetMax: number | null;
  interestCategory: AudienceInterestCategory;
  matchingAudienceCount: number;
  consentedPreferencesOnly: boolean;
  createdAt?: string;
}

export interface AudienceDistributionPayload {
  byInterest: Array<{ category: AudienceInterestCategory; audienceCount: number }>;
  bySegment: Array<{
    name: string;
    audienceCount: number;
    interestCategory: AudienceInterestCategory;
  }>;
}

export interface AudiencesListPayload {
  items: AudienceSegment[];
  count: number;
  totalMatchingAudience: number;
  distribution: AudienceDistributionPayload;
}

export const audienceSegmentFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Segment name must be at least 3 characters')
      .max(140, 'Segment name cannot exceed 140 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Segment description must be at least 10 characters')
      .max(600, 'Segment description cannot exceed 600 characters'),
    preferredLocations: z.array(z.string().trim().min(2).max(100)).default([]),
    preferredPropertyTypes: z
      .array(
        z.enum([
          'APARTMENT',
          'VILLA',
          'INDEPENDENT_HOUSE',
          'RESIDENTIAL_PLOT',
          'COMMERCIAL',
          'OFFICE',
          'WAREHOUSE',
          'AGRICULTURAL_LAND',
        ]),
      )
      .default([]),
    budgetMin: z
      .number({ invalid_type_error: 'Minimum budget must be a valid number' })
      .finite()
      .nonnegative('Minimum budget cannot be negative')
      .optional(),
    budgetMax: z
      .number({ invalid_type_error: 'Maximum budget must be a valid number' })
      .finite()
      .positive('Maximum budget must be greater than zero')
      .optional(),
    interestCategory: z.enum(['BUYER', 'TENANT', 'BOTH']),
  })
  .strict('Protected or unpermitted attributes are not permitted in segmentation')
  .refine(
    (data) =>
      data.budgetMin === undefined ||
      data.budgetMax === undefined ||
      data.budgetMax >= data.budgetMin,
    {
      message: 'Maximum budget must be greater than or equal to minimum budget',
      path: ['budgetMax'],
    },
  );

export type AudienceSegmentFormValues = z.infer<typeof audienceSegmentFormSchema>;

const STORAGE_KEY = 'estatehub_marketing_audience_segments_v1';

interface StoredSegmentRecord {
  id: string;
  name: string;
  description: string;
  preferredLocations: string[];
  preferredPropertyTypes: SegmentPropertyType[];
  budgetMin: number | null;
  budgetMax: number | null;
  interestCategory: AudienceInterestCategory;
  createdAt: string;
}

// Consented aggregate preference cohorts (non-sensitive preferences only; zero PII)
const CONSENTED_PREFERENCE_COHORTS: Array<{
  interest: 'BUYER' | 'TENANT';
  city: string;
  propertyType: SegmentPropertyType;
  budgetMin: number;
  budgetMax: number;
  count: number;
}> = [
  { interest: 'BUYER', city: 'Hyderabad', propertyType: 'VILLA', budgetMin: 15000000, budgetMax: 60000000, count: 5400 },
  { interest: 'BUYER', city: 'Bengaluru', propertyType: 'VILLA', budgetMin: 15000000, budgetMax: 50000000, count: 4600 },
  { interest: 'BUYER', city: 'Mumbai', propertyType: 'VILLA', budgetMin: 20000000, budgetMax: 80000000, count: 4200 },
  { interest: 'BUYER', city: 'Vijayawada', propertyType: 'RESIDENTIAL_PLOT', budgetMin: 3000000, budgetMax: 9000000, count: 8200 },
  { interest: 'BUYER', city: 'Amaravati', propertyType: 'RESIDENTIAL_PLOT', budgetMin: 3000000, budgetMax: 9000000, count: 9400 },
  { interest: 'BUYER', city: 'Guntur', propertyType: 'RESIDENTIAL_PLOT', budgetMin: 3000000, budgetMax: 9000000, count: 5200 },
  { interest: 'BUYER', city: 'Hyderabad', propertyType: 'APARTMENT', budgetMin: 6000000, budgetMax: 16000000, count: 7800 },
  { interest: 'BUYER', city: 'Chennai', propertyType: 'APARTMENT', budgetMin: 5500000, budgetMax: 14000000, count: 6100 },
  { interest: 'TENANT', city: 'Pune', propertyType: 'APARTMENT', budgetMin: 25000, budgetMax: 55000, count: 9800 },
  { interest: 'TENANT', city: 'Bengaluru', propertyType: 'APARTMENT', budgetMin: 25000, budgetMax: 60000, count: 12400 },
  { interest: 'TENANT', city: 'Hyderabad', propertyType: 'APARTMENT', budgetMin: 25000, budgetMax: 55000, count: 9300 },
  { interest: 'TENANT', city: 'Visakhapatnam', propertyType: 'INDEPENDENT_HOUSE', budgetMin: 18000, budgetMax: 45000, count: 3100 },
  { interest: 'BUYER', city: 'Bengaluru', propertyType: 'OFFICE', budgetMin: 12000000, budgetMax: 45000000, count: 2900 },
];

export function computeMatchingCohortCount(
  segment: Pick<
    AudienceSegment,
    | 'interestCategory'
    | 'preferredLocations'
    | 'preferredPropertyTypes'
    | 'budgetMin'
    | 'budgetMax'
  >,
): number {
  const locSet = new Set(segment.preferredLocations.map((l) => l.trim().toLowerCase()));
  const typeSet = new Set(segment.preferredPropertyTypes);

  return CONSENTED_PREFERENCE_COHORTS.filter((cohort) => {
    if (segment.interestCategory !== 'BOTH' && cohort.interest !== segment.interestCategory) {
      return false;
    }
    if (locSet.size > 0 && !locSet.has(cohort.city.toLowerCase())) {
      return false;
    }
    if (typeSet.size > 0 && !typeSet.has(cohort.propertyType)) {
      return false;
    }
    if (segment.budgetMin !== null && cohort.budgetMax < segment.budgetMin) {
      return false;
    }
    if (segment.budgetMax !== null && cohort.budgetMin > segment.budgetMax) {
      return false;
    }
    return true;
  }).reduce((sum, cohort) => sum + cohort.count, 0);
}

function seedDefaultSegments(): StoredSegmentRecord[] {
  return [
    {
      id: 'seg-nri-villa',
      name: 'NRI & Luxury Villa Buyers',
      description: 'High-intent consented buyers seeking verified gated villas in metro hubs.',
      preferredLocations: ['Hyderabad', 'Bengaluru', 'Mumbai'],
      preferredPropertyTypes: ['VILLA'],
      budgetMin: 15000000,
      budgetMax: 80000000,
      interestCategory: 'BUYER',
      createdAt: '2026-12-20T09:00:00.000Z',
    },
    {
      id: 'seg-capital-plots',
      name: 'Capital Corridor Plot Investors',
      description: 'Approved residential plot seekers across Andhra Pradesh growth corridors.',
      preferredLocations: ['Vijayawada', 'Amaravati', 'Guntur'],
      preferredPropertyTypes: ['RESIDENTIAL_PLOT'],
      budgetMin: 3000000,
      budgetMax: 9000000,
      interestCategory: 'BUYER',
      createdAt: '2026-12-21T09:00:00.000Z',
    },
    {
      id: 'seg-it-rentals',
      name: 'IT Park Rental Seekers',
      description: 'Verified apartment tenants seeking ready-to-move rentals near tech hubs.',
      preferredLocations: ['Pune', 'Bengaluru', 'Hyderabad'],
      preferredPropertyTypes: ['APARTMENT'],
      budgetMin: 25000,
      budgetMax: 55000,
      interestCategory: 'TENANT',
      createdAt: '2026-12-22T09:00:00.000Z',
    },
  ];
}

function readStoredSegments(): StoredSegmentRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as StoredSegmentRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read failures.
  }

  const seeded = seedDefaultSegments();
  writeStoredSegments(seeded);
  return seeded;
}

function writeStoredSegments(records: StoredSegmentRecord[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write failures.
  }
}

function mapRecordToSegment(record: StoredSegmentRecord): AudienceSegment {
  return {
    ...record,
    matchingAudienceCount: computeMatchingCohortCount(record),
    consentedPreferencesOnly: true,
  };
}

function buildDistribution(items: AudienceSegment[]): AudienceDistributionPayload {
  return {
    byInterest: [
      {
        category: 'BUYER',
        audienceCount: items
          .filter((i) => i.interestCategory === 'BUYER')
          .reduce((sum, i) => sum + i.matchingAudienceCount, 0),
      },
      {
        category: 'TENANT',
        audienceCount: items
          .filter((i) => i.interestCategory === 'TENANT')
          .reduce((sum, i) => sum + i.matchingAudienceCount, 0),
      },
      {
        category: 'BOTH',
        audienceCount: items
          .filter((i) => i.interestCategory === 'BOTH')
          .reduce((sum, i) => sum + i.matchingAudienceCount, 0),
      },
    ],
    bySegment: items.map((i) => ({
      name: i.name,
      audienceCount: i.matchingAudienceCount,
      interestCategory: i.interestCategory,
    })),
  };
}

export const audienceService = {
  async listAudienceSegments(
    params: {
      interestCategory?: AudienceInterestCategory;
      propertyType?: SegmentPropertyType;
      search?: string;
    } = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<AudiencesListPayload>> {
    if (!useMock) {
      const qs = new URLSearchParams();
      if (params.interestCategory) qs.set('interestCategory', params.interestCategory);
      if (params.propertyType) qs.set('propertyType', params.propertyType);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      return backendApiClient.get<AudiencesListPayload>(
        `/marketing/audiences${querySuffix}`,
        { bypassMockGuard: true },
      );
    }

    const search = params.search?.trim().toLowerCase() ?? '';
    const items = readStoredSegments()
      .map(mapRecordToSegment)
      .filter((item) => {
        if (params.interestCategory && item.interestCategory !== params.interestCategory) {
          return false;
        }
        if (
          params.propertyType &&
          item.preferredPropertyTypes.length > 0 &&
          !item.preferredPropertyTypes.includes(params.propertyType)
        ) {
          return false;
        }
        if (search) {
          const text =
            `${item.name} ${item.description} ${item.preferredLocations.join(' ')} ${item.preferredPropertyTypes.join(' ')}`.toLowerCase();
          if (!text.includes(search)) return false;
        }
        return true;
      });

    return {
      success: true,
      message: 'Audience segments fetched',
      data: {
        items,
        count: items.length,
        totalMatchingAudience: items.reduce(
          (sum, i) => sum + i.matchingAudienceCount,
          0,
        ),
        distribution: buildDistribution(items),
      },
      source: 'MOCK',
    };
  },

  async createAudienceSegment(
    values: AudienceSegmentFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<AudienceSegment>> {
    const parsed = audienceSegmentFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid audience segment criteria',
        source: 'MOCK',
      };
    }

    if (!useMock) {
      return backendApiClient.post<AudienceSegment>(
        '/marketing/audiences',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const newRecord: StoredSegmentRecord = {
      id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: parsed.data.name,
      description: parsed.data.description,
      preferredLocations: [...new Set(parsed.data.preferredLocations.map((l) => l.trim()))],
      preferredPropertyTypes: [...new Set(parsed.data.preferredPropertyTypes)],
      budgetMin: parsed.data.budgetMin ?? null,
      budgetMax: parsed.data.budgetMax ?? null,
      interestCategory: parsed.data.interestCategory,
      createdAt: new Date().toISOString(),
    };

    writeStoredSegments([newRecord, ...readStoredSegments()]);
    return {
      success: true,
      message: 'Audience segment created successfully',
      data: mapRecordToSegment(newRecord),
      source: 'MOCK',
    };
  },

  async updateAudienceSegment(
    id: string,
    values: AudienceSegmentFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<AudienceSegment>> {
    const parsed = audienceSegmentFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid audience segment criteria',
        source: 'MOCK',
      };
    }

    if (!useMock) {
      return backendApiClient.patch<AudienceSegment>(
        `/marketing/audiences/${encodeURIComponent(id)}`,
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const records = readStoredSegments();
    const existing = records.find((r) => r.id === id);
    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Audience segment not found',
        source: 'MOCK',
      };
    }

    const updatedRecord: StoredSegmentRecord = {
      ...existing,
      name: parsed.data.name,
      description: parsed.data.description,
      preferredLocations: [...new Set(parsed.data.preferredLocations.map((l) => l.trim()))],
      preferredPropertyTypes: [...new Set(parsed.data.preferredPropertyTypes)],
      budgetMin: parsed.data.budgetMin ?? null,
      budgetMax: parsed.data.budgetMax ?? null,
      interestCategory: parsed.data.interestCategory,
    };

    writeStoredSegments(records.map((r) => (r.id === id ? updatedRecord : r)));
    return {
      success: true,
      message: 'Audience segment updated successfully',
      data: mapRecordToSegment(updatedRecord),
      source: 'MOCK',
    };
  },

  async deleteAudienceSegment(
    id: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ id: string; removed: boolean }>> {
    if (!useMock) {
      return backendApiClient.delete<{ id: string; removed: boolean }>(
        `/marketing/audiences/${encodeURIComponent(id)}`,
        { bypassMockGuard: true },
      );
    }

    const records = readStoredSegments();
    if (!records.some((r) => r.id === id)) {
      return {
        success: false,
        statusCode: 404,
        error: 'Audience segment not found',
        source: 'MOCK',
      };
    }

    writeStoredSegments(records.filter((r) => r.id !== id));
    return {
      success: true,
      message: 'Audience segment deleted successfully',
      data: { id, removed: true },
      source: 'MOCK',
    };
  },
};
