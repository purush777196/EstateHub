import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT';
export type EligibilityScope = 'ALL_PUBLISHED' | 'SPECIFIC_PROPERTIES';
export type PromotionStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'INACTIVE';

export interface EligiblePropertySummary {
  id: string;
  title: string;
  city: string;
  price: number;
}

export interface PromotionalOffer {
  id: string;
  title: string;
  description: string;
  promoCode: string;
  discountType: DiscountType;
  discountValue: number;
  eligibilityScope: EligibilityScope;
  eligiblePropertyIds: string[];
  eligibleProperties: EligiblePropertySummary[];
  startDate: string;
  endDate: string;
  isActive: boolean;
  status: PromotionStatus;
  managedBy?: string;
  createdAt?: string;
}

export interface PromotionsListPayload {
  items: PromotionalOffer[];
  count: number;
  summary: {
    activeCount: number;
    scheduledCount: number;
    inactiveCount: number;
    expiredCount: number;
    totalNonExpired: number;
  };
}

export const promotionFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Promotion title must be at least 3 characters')
      .max(160, 'Promotion title cannot exceed 160 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Promotion description must be at least 10 characters')
      .max(1000, 'Promotion description cannot exceed 1000 characters'),
    promoCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,32}$/, 'Promo code must be 3-32 alphanumeric characters')
      .optional()
      .or(z.literal('')),
    discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
    discountValue: z.coerce
      .number({ invalid_type_error: 'Discount value must be a valid number' })
      .finite('Discount value must be finite')
      .positive('Discount value must be greater than zero'),
    eligibilityScope: z.enum(['ALL_PUBLISHED', 'SPECIFIC_PROPERTIES']),
    eligiblePropertyIds: z.array(z.string()).default([]),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be YYYY-MM-DD'),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Promotion expiry date must be on or after the start date',
    path: ['endDate'],
  })
  .refine(
    (data) => data.discountType !== 'PERCENTAGE' || data.discountValue <= 100,
    {
      message: 'Percentage discount cannot exceed 100%',
      path: ['discountValue'],
    },
  )
  .refine(
    (data) =>
      data.eligibilityScope !== 'SPECIFIC_PROPERTIES' ||
      data.eligiblePropertyIds.length > 0,
    {
      message: 'Select at least one eligible property',
      path: ['eligiblePropertyIds'],
    },
  );

export type PromotionFormValues = z.infer<typeof promotionFormSchema>;

const STORAGE_KEY = 'estatehub_marketing_promotions_v1';

interface StoredPromotionRecord {
  id: string;
  title: string;
  description: string;
  promoCode: string;
  discountType: DiscountType;
  discountValue: number;
  eligibilityScope: EligibilityScope;
  eligiblePropertyIds: string[];
  startDate: string;
  endDate: string;
  isActive: boolean;
  managedBy: string;
  createdAt: string;
}

export function getTodayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function offsetIsoDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function computePromotionStatus(
  startDate: string,
  endDate: string,
  isActive: boolean,
  todayUtc = getTodayUtc(),
): PromotionStatus {
  if (endDate < todayUtc) {
    return 'EXPIRED';
  }
  if (!isActive) {
    return 'INACTIVE';
  }
  if (startDate > todayUtc) {
    return 'SCHEDULED';
  }
  return 'ACTIVE';
}

export interface DiscountPreviewMetrics {
  baseAmount: number;
  discountAmount: number;
  finalAmount: number;
  savingsPercent: number;
  exceedsBaseAmount: boolean;
}

export function calculateDiscountPreview(
  baseAmount: number,
  discountType: DiscountType,
  discountValue: number,
): DiscountPreviewMetrics {
  const safeBase = Number.isFinite(baseAmount) && baseAmount > 0 ? baseAmount : 0;
  const safeValue = Number.isFinite(discountValue) && discountValue > 0 ? discountValue : 0;

  const rawDiscount =
    discountType === 'PERCENTAGE'
      ? (safeBase * Math.min(safeValue, 100)) / 100
      : safeValue;

  const exceedsBaseAmount =
    (discountType === 'PERCENTAGE' && safeValue > 100) ||
    (safeBase > 0 && rawDiscount > safeBase);

  const boundedDiscount = Math.min(rawDiscount, safeBase);
  const finalAmount = Math.max(0, Number((safeBase - boundedDiscount).toFixed(2)));
  const savingsPercent =
    safeBase > 0 ? Number(((boundedDiscount / safeBase) * 100).toFixed(1)) : 0;

  return {
    baseAmount: safeBase,
    discountAmount: Number(boundedDiscount.toFixed(2)),
    finalAmount,
    savingsPercent,
    exceedsBaseAmount,
  };
}

function generatePromoCode(title: string): string {
  const stem = title
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return `${stem || 'PROMO'}${Math.floor(10 + Math.random() * 89)}`;
}

function seedDefaultPromotions(): StoredPromotionRecord[] {
  return [
    {
      id: 'promo-festive-50',
      title: 'Festive Stamp Duty Assistance',
      description: 'Flat INR 2.5 Lakh closing assistance across verified residential listings.',
      promoCode: 'FESTIVE50',
      discountType: 'FIXED_AMOUNT',
      discountValue: 250000,
      eligibilityScope: 'ALL_PUBLISHED',
      eligiblePropertyIds: [],
      startDate: offsetIsoDays(-2),
      endDate: offsetIsoDays(35),
      isActive: true,
      managedBy: 'Neha Marketing',
      createdAt: new Date().toISOString(),
    },
  ];
}

function readStoredPromotions(): StoredPromotionRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as StoredPromotionRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors in constrained test environments.
  }

  const seeded = seedDefaultPromotions();
  writeStoredPromotions(seeded);
  return seeded;
}

function writeStoredPromotions(records: StoredPromotionRecord[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write errors.
  }
}

function mapRecordToOffer(
  record: StoredPromotionRecord,
  propertyMap: Map<string, Property>,
  todayUtc = getTodayUtc(),
): PromotionalOffer {
  const eligibleProperties: EligiblePropertySummary[] = record.eligiblePropertyIds
    .map((id) => propertyMap.get(id))
    .filter((p): p is Property => Boolean(p))
    .map((p) => ({
      id: p.id,
      title: p.title,
      city: p.city,
      price: p.price,
    }));

  return {
    id: record.id,
    title: record.title,
    description: record.description,
    promoCode: record.promoCode,
    discountType: record.discountType,
    discountValue: record.discountValue,
    eligibilityScope: record.eligibilityScope,
    eligiblePropertyIds: record.eligiblePropertyIds,
    eligibleProperties,
    startDate: record.startDate,
    endDate: record.endDate,
    isActive: record.isActive,
    status: computePromotionStatus(
      record.startDate,
      record.endDate,
      record.isActive,
      todayUtc,
    ),
    managedBy: record.managedBy,
    createdAt: record.createdAt,
  };
}

function validateEligibleCap(
  values: Pick<
    PromotionFormValues,
    'discountType' | 'discountValue' | 'eligibilityScope' | 'eligiblePropertyIds'
  >,
  publishedProperties: Property[],
): string | null {
  if (values.discountType === 'PERCENTAGE') {
    if (values.discountValue > 100) {
      return 'Percentage discount cannot exceed 100%';
    }
    return null;
  }

  if (values.eligibilityScope === 'SPECIFIC_PROPERTIES') {
    const selected = publishedProperties.filter((p) =>
      values.eligiblePropertyIds.includes(p.id),
    );
    if (selected.length !== values.eligiblePropertyIds.length) {
      return 'All selected eligible properties must be published and available';
    }
    const minPrice = Math.min(...selected.map((p) => p.price));
    if (values.discountValue > minPrice) {
      return `Fixed discount cannot exceed the lowest eligible property price (${minPrice})`;
    }
    return null;
  }

  if (publishedProperties.length > 0) {
    const minPublishedPrice = Math.min(...publishedProperties.map((p) => p.price));
    if (values.discountValue > minPublishedPrice) {
      return `Fixed discount cannot exceed the lowest eligible published property price (${minPublishedPrice})`;
    }
  }
  return null;
}

const STATUS_ORDER: Record<PromotionStatus, number> = {
  ACTIVE: 0,
  SCHEDULED: 1,
  INACTIVE: 2,
  EXPIRED: 3,
};

export const promotionService = {
  async listPromotions(
    params: { status?: PromotionStatus; search?: string; includeExpired?: boolean } = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PromotionsListPayload>> {
    if (!useMock) {
      const qs = new URLSearchParams();
      if (params.status) qs.set('status', params.status);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      if (params.includeExpired !== undefined) {
        qs.set('includeExpired', String(params.includeExpired));
      }
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      return backendApiClient.get<PromotionsListPayload>(
        `/marketing/promotions${querySuffix}`,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    const records = readStoredPromotions();
    const properties = usePropertyStore.getState().properties;
    const propertyMap = new Map(properties.map((p) => [p.id, p]));

    const allOffers = records.map((record) =>
      mapRecordToOffer(record, propertyMap, todayUtc),
    );

    const activeCount = allOffers.filter((i) => i.status === 'ACTIVE').length;
    const scheduledCount = allOffers.filter((i) => i.status === 'SCHEDULED').length;
    const inactiveCount = allOffers.filter((i) => i.status === 'INACTIVE').length;
    const expiredCount = allOffers.filter((i) => i.status === 'EXPIRED').length;

    const includeExpired = params.includeExpired === true || params.status === 'EXPIRED';
    const search = params.search?.trim().toLowerCase() ?? '';

    const filtered = allOffers
      .filter((item) => {
        if (!includeExpired && item.status === 'EXPIRED') return false;
        if (params.status && item.status !== params.status) return false;
        if (search) {
          const propsText = item.eligibleProperties
            .map((p) => `${p.title} ${p.city}`)
            .join(' ');
          const text =
            `${item.title} ${item.description} ${item.promoCode} ${propsText}`.toLowerCase();
          if (!text.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const statusDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        if (statusDiff !== 0) return statusDiff;
        return a.startDate.localeCompare(b.startDate);
      });

    return {
      success: true,
      message: 'Promotional offers fetched',
      data: {
        items: filtered,
        count: filtered.length,
        summary: {
          activeCount,
          scheduledCount,
          inactiveCount,
          expiredCount,
          totalNonExpired: activeCount + scheduledCount + inactiveCount,
        },
      },
      source: 'MOCK',
    };
  },

  async createPromotion(
    values: PromotionFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PromotionalOffer>> {
    const parsed = promotionFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid promotional offer details',
        source: 'MOCK',
      };
    }

    const payload = {
      ...parsed.data,
      promoCode: parsed.data.promoCode?.trim().toUpperCase() || undefined,
    };

    if (!useMock) {
      return backendApiClient.post<PromotionalOffer>(
        '/marketing/promotions',
        payload,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    if (payload.endDate < todayUtc) {
      return {
        success: false,
        statusCode: 400,
        error: 'Promotion expiry date cannot be in the past',
        source: 'MOCK',
      };
    }

    const properties = usePropertyStore.getState().properties;
    const published = properties.filter((p) => p.listingStatus === 'PUBLISHED');
    const capError = validateEligibleCap(payload, published);
    if (capError) {
      return {
        success: false,
        statusCode: 400,
        error: capError,
        source: 'MOCK',
      };
    }

    const newRecord: StoredPromotionRecord = {
      id: `promo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: payload.title,
      description: payload.description,
      promoCode: payload.promoCode || generatePromoCode(payload.title),
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      eligibilityScope: payload.eligibilityScope,
      eligiblePropertyIds:
        payload.eligibilityScope === 'SPECIFIC_PROPERTIES'
          ? [...new Set(payload.eligiblePropertyIds)]
          : [],
      startDate: payload.startDate,
      endDate: payload.endDate,
      isActive: true,
      managedBy: useAuthStore.getState().currentUser?.name ?? 'Marketing Manager',
      createdAt: new Date().toISOString(),
    };

    const next = [newRecord, ...readStoredPromotions()];
    writeStoredPromotions(next);

    const propertyMap = new Map(properties.map((p) => [p.id, p]));
    return {
      success: true,
      message: 'Promotional offer created successfully',
      data: mapRecordToOffer(newRecord, propertyMap, todayUtc),
      source: 'MOCK',
    };
  },

  async updatePromotion(
    id: string,
    values: PromotionFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PromotionalOffer>> {
    const parsed = promotionFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid promotional offer details',
        source: 'MOCK',
      };
    }

    const payload = {
      ...parsed.data,
      promoCode: parsed.data.promoCode?.trim().toUpperCase() || undefined,
    };

    if (!useMock) {
      return backendApiClient.patch<PromotionalOffer>(
        `/marketing/promotions/${encodeURIComponent(id)}`,
        payload,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    if (payload.endDate < todayUtc) {
      return {
        success: false,
        statusCode: 400,
        error: 'Promotion expiry date cannot be in the past',
        source: 'MOCK',
      };
    }

    const records = readStoredPromotions();
    const existing = records.find((r) => r.id === id);
    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Promotional offer not found',
        source: 'MOCK',
      };
    }

    const properties = usePropertyStore.getState().properties;
    const published = properties.filter((p) => p.listingStatus === 'PUBLISHED');
    const capError = validateEligibleCap(payload, published);
    if (capError) {
      return {
        success: false,
        statusCode: 400,
        error: capError,
        source: 'MOCK',
      };
    }

    const updatedRecord: StoredPromotionRecord = {
      ...existing,
      title: payload.title,
      description: payload.description,
      promoCode: payload.promoCode || existing.promoCode,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      eligibilityScope: payload.eligibilityScope,
      eligiblePropertyIds:
        payload.eligibilityScope === 'SPECIFIC_PROPERTIES'
          ? [...new Set(payload.eligiblePropertyIds)]
          : [],
      startDate: payload.startDate,
      endDate: payload.endDate,
    };

    writeStoredPromotions(records.map((r) => (r.id === id ? updatedRecord : r)));

    const propertyMap = new Map(properties.map((p) => [p.id, p]));
    return {
      success: true,
      message: 'Promotional offer updated successfully',
      data: mapRecordToOffer(updatedRecord, propertyMap, todayUtc),
      source: 'MOCK',
    };
  },

  async togglePromotionStatus(
    id: string,
    isActive: boolean,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PromotionalOffer>> {
    if (!useMock) {
      return backendApiClient.patch<PromotionalOffer>(
        `/marketing/promotions/${encodeURIComponent(id)}/status`,
        { isActive },
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    const records = readStoredPromotions();
    const existing = records.find((r) => r.id === id);

    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Promotional offer not found',
        source: 'MOCK',
      };
    }

    if (isActive && existing.endDate < todayUtc) {
      return {
        success: false,
        statusCode: 400,
        error: 'Cannot activate an expired promotion without extending its expiry date',
        source: 'MOCK',
      };
    }

    const updatedRecord: StoredPromotionRecord = {
      ...existing,
      isActive,
    };

    writeStoredPromotions(records.map((r) => (r.id === id ? updatedRecord : r)));

    const properties = usePropertyStore.getState().properties;
    const propertyMap = new Map(properties.map((p) => [p.id, p]));
    return {
      success: true,
      message: `Promotion ${isActive ? 'activated' : 'deactivated'} successfully`,
      data: mapRecordToOffer(updatedRecord, propertyMap, todayUtc),
      source: 'MOCK',
    };
  },
};
