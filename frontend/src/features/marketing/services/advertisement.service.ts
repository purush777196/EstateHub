import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export type BannerPlacement =
  | 'HOME_HERO'
  | 'SEARCH_SIDEBAR'
  | 'LISTING_SPOTLIGHT'
  | 'CATEGORY_TOP';

export type AdvertisementStatus = 'ACTIVE' | 'SCHEDULED' | 'INACTIVE' | 'EXPIRED';

export const BANNER_PLACEMENTS: Array<{ value: BannerPlacement; label: string }> = [
  { value: 'HOME_HERO', label: 'Home Page Hero Banner' },
  { value: 'SEARCH_SIDEBAR', label: 'Search Results Sidebar' },
  { value: 'LISTING_SPOTLIGHT', label: 'Listing Spotlight Card' },
  { value: 'CATEGORY_TOP', label: 'Category Top Banner' },
];

export const MAX_BANNER_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_BANNER_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface AdvertisementItem {
  id: string;
  title: string;
  description: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  propertyLocality: string;
  propertyPrice: number;
  propertyStatus: string;
  placement: BannerPlacement;
  bannerImageUrl: string;
  bannerFileName: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  status: AdvertisementStatus;
  managedBy?: string;
  createdAt?: string;
}

export interface AdvertisementsListPayload {
  items: AdvertisementItem[];
  count: number;
  summary: {
    activeCount: number;
    scheduledCount: number;
    inactiveCount: number;
    expiredCount: number;
    totalNonExpired: number;
  };
}

export const advertisementFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Advertisement title must be at least 3 characters')
      .max(160, 'Advertisement title cannot exceed 160 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Advertisement description must be at least 10 characters')
      .max(1000, 'Advertisement description cannot exceed 1000 characters'),
    propertyId: z.string().trim().min(1, 'Please select an eligible target property'),
    placement: z.enum([
      'HOME_HERO',
      'SEARCH_SIDEBAR',
      'LISTING_SPOTLIGHT',
      'CATEGORY_TOP',
    ]),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be YYYY-MM-DD'),
    bannerImageBase64: z.string().optional(),
    bannerFileName: z.string().optional(),
    approvedMediaUrl: z.string().optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Advertisement expiry date must be on or after the start date',
    path: ['endDate'],
  })
  .refine(
    (data) => Boolean(data.bannerImageBase64?.trim() || data.approvedMediaUrl?.trim()),
    {
      message: 'Upload a banner image or select approved property media',
      path: ['bannerImageBase64'],
    },
  );

export type AdvertisementFormValues = z.infer<typeof advertisementFormSchema>;

const STORAGE_KEY = 'estatehub_marketing_advertisements_v1';

interface StoredAdvertisementRecord {
  id: string;
  title: string;
  description: string;
  propertyId: string;
  placement: BannerPlacement;
  bannerImageUrl: string;
  bannerFileName: string;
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

export function computeAdvertisementStatus(
  startDate: string,
  endDate: string,
  isActive: boolean,
  todayUtc = getTodayUtc(),
): AdvertisementStatus {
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

export function validateBannerImageFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
): string | null {
  if (file.size <= 0) {
    return 'Selected banner image file is empty';
  }
  if (file.size > MAX_BANNER_IMAGE_BYTES) {
    return 'Banner image must be 5 MB or smaller';
  }
  if (
    !ALLOWED_BANNER_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_BANNER_MIME_TYPES)[number],
    )
  ) {
    return 'Banner image must be JPG, PNG, or WebP format';
  }
  return null;
}

function isApprovedMediaInput(
  property: Property,
  bannerImageBase64?: string,
  approvedMediaUrl?: string,
): { ok: true; url: string } | { ok: false; error: string } {
  if (bannerImageBase64) {
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(bannerImageBase64)) {
      return {
        ok: false,
        error: 'Uploaded banner image must be valid JPG, PNG, or WebP content',
      };
    }
    return { ok: true, url: bannerImageBase64 };
  }

  if (approvedMediaUrl) {
    const clean = approvedMediaUrl.trim();
    const matchesProperty = property.images.includes(clean);
    const isLocalUpload = /^\/uploads\/properties\/[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png)$/i.test(
      clean,
    );
    if (!matchesProperty && !isLocalUpload) {
      return {
        ok: false,
        error: 'Only approved property media or uploaded JPG/PNG/WebP images are allowed',
      };
    }
    return { ok: true, url: clean };
  }

  return {
    ok: false,
    error: 'Provide a banner image upload or select approved property media',
  };
}

function seedDefaultAdvertisements(properties: Property[]): StoredAdvertisementRecord[] {
  const firstPublished = properties.find((p) => p.listingStatus === 'PUBLISHED');
  if (!firstPublished) return [];
  return [
    {
      id: 'ad-festive-hero-1',
      title: 'Festive Zero-Brokerage Showcase Across 10 Cities',
      description: `Verified featured showcase highlighting ${firstPublished.title} in ${firstPublished.city}.`,
      propertyId: firstPublished.id,
      placement: 'HOME_HERO',
      bannerImageUrl: firstPublished.images[0] ?? '',
      bannerFileName: 'hero-showcase.webp',
      startDate: offsetIsoDays(-2),
      endDate: offsetIsoDays(35),
      isActive: true,
      managedBy: 'Neha Marketing',
      createdAt: new Date().toISOString(),
    },
  ];
}

function readStoredAds(): StoredAdvertisementRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as StoredAdvertisementRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors.
  }

  const seeded = seedDefaultAdvertisements(usePropertyStore.getState().properties);
  writeStoredAds(seeded);
  return seeded;
}

function writeStoredAds(records: StoredAdvertisementRecord[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write errors.
  }
}

function mapAdRecord(
  record: StoredAdvertisementRecord,
  property: Property,
  todayUtc = getTodayUtc(),
): AdvertisementItem {
  return {
    id: record.id,
    title: record.title,
    description: record.description,
    propertyId: property.id,
    propertyTitle: property.title,
    propertyCity: property.city,
    propertyLocality: property.locality,
    propertyPrice: property.price,
    propertyStatus: property.listingStatus,
    placement: record.placement,
    bannerImageUrl: record.bannerImageUrl,
    bannerFileName: record.bannerFileName,
    startDate: record.startDate,
    endDate: record.endDate,
    isActive: record.isActive,
    status: computeAdvertisementStatus(
      record.startDate,
      record.endDate,
      record.isActive,
      todayUtc,
    ),
    managedBy: record.managedBy,
    createdAt: record.createdAt,
  };
}

const STATUS_ORDER: Record<AdvertisementStatus, number> = {
  ACTIVE: 0,
  SCHEDULED: 1,
  INACTIVE: 2,
  EXPIRED: 3,
};

export const advertisementService = {
  async listAdvertisements(
    params: {
      status?: AdvertisementStatus;
      placement?: BannerPlacement;
      search?: string;
      includeExpired?: boolean;
    } = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<AdvertisementsListPayload>> {
    if (!useMock) {
      const qs = new URLSearchParams();
      if (params.status) qs.set('status', params.status);
      if (params.placement) qs.set('placement', params.placement);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      if (params.includeExpired !== undefined) {
        qs.set('includeExpired', String(params.includeExpired));
      }
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      return backendApiClient.get<AdvertisementsListPayload>(
        `/marketing/advertisements${querySuffix}`,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    const records = readStoredAds();
    const properties = usePropertyStore.getState().properties;
    const propertyMap = new Map(properties.map((p) => [p.id, p]));
    const includeExpired = params.includeExpired === true || params.status === 'EXPIRED';

    const allItems = records
      .map((record) => {
        const property = propertyMap.get(record.propertyId);
        if (!property) return null;
        if (property.listingStatus !== 'PUBLISHED' && !includeExpired) return null;
        return mapAdRecord(record, property, todayUtc);
      })
      .filter((item): item is AdvertisementItem => item !== null);

    const activeCount = allItems.filter((i) => i.status === 'ACTIVE').length;
    const scheduledCount = allItems.filter((i) => i.status === 'SCHEDULED').length;
    const inactiveCount = allItems.filter((i) => i.status === 'INACTIVE').length;
    const expiredCount = allItems.filter((i) => i.status === 'EXPIRED').length;

    const search = params.search?.trim().toLowerCase() ?? '';
    const filtered = allItems
      .filter((item) => {
        if (!includeExpired && item.status === 'EXPIRED') return false;
        if (params.status && item.status !== params.status) return false;
        if (params.placement && item.placement !== params.placement) return false;
        if (search) {
          const text =
            `${item.title} ${item.description} ${item.propertyTitle} ${item.propertyCity} ${item.placement}`.toLowerCase();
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
      message: 'Advertisements fetched',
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

  async getPublicActiveAdvertisements(
    placement?: BannerPlacement,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<AdvertisementsListPayload>> {
    if (!useMock) {
      const qs = placement ? `?placement=${encodeURIComponent(placement)}` : '';
      return backendApiClient.get<AdvertisementsListPayload>(
        `/marketing/advertisements/public${qs}`,
        { bypassMockGuard: true },
      );
    }

    const res = await this.listAdvertisements({ status: 'ACTIVE', placement }, true);
    if (!res.success || !res.data) return res;
    const activePublished = res.data.items.filter(
      (item) => item.status === 'ACTIVE' && item.propertyStatus === 'PUBLISHED',
    );
    return {
      ...res,
      data: {
        ...res.data,
        items: activePublished,
        count: activePublished.length,
      },
    };
  },

  async createAdvertisement(
    values: AdvertisementFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<AdvertisementItem>> {
    const parsed = advertisementFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid advertisement details',
        source: 'MOCK',
      };
    }

    if (!useMock) {
      return backendApiClient.post<AdvertisementItem>(
        '/marketing/advertisements',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    if (parsed.data.endDate < todayUtc) {
      return {
        success: false,
        statusCode: 400,
        error: 'Advertisement expiry date cannot be in the past',
        source: 'MOCK',
      };
    }

    const property = usePropertyStore
      .getState()
      .properties.find((p) => p.id === parsed.data.propertyId);

    if (!property || property.listingStatus !== 'PUBLISHED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Only published, available properties can be advertised',
        source: 'MOCK',
      };
    }

    const mediaCheck = isApprovedMediaInput(
      property,
      parsed.data.bannerImageBase64,
      parsed.data.approvedMediaUrl,
    );
    if (!mediaCheck.ok) {
      return {
        success: false,
        statusCode: 400,
        error: mediaCheck.error,
        source: 'MOCK',
      };
    }

    const newRecord: StoredAdvertisementRecord = {
      id: `ad-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: parsed.data.title,
      description: parsed.data.description,
      propertyId: property.id,
      placement: parsed.data.placement,
      bannerImageUrl: mediaCheck.url,
      bannerFileName: parsed.data.bannerFileName?.trim() || 'banner-image.webp',
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      isActive: true,
      managedBy: useAuthStore.getState().currentUser?.name ?? 'Marketing Manager',
      createdAt: new Date().toISOString(),
    };

    writeStoredAds([newRecord, ...readStoredAds()]);
    return {
      success: true,
      message: 'Advertisement created successfully',
      data: mapAdRecord(newRecord, property, todayUtc),
      source: 'MOCK',
    };
  },

  async updateAdvertisement(
    id: string,
    updates: Partial<AdvertisementFormValues> & { isActive?: boolean },
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<AdvertisementItem>> {
    if (!useMock) {
      return backendApiClient.patch<AdvertisementItem>(
        `/marketing/advertisements/${encodeURIComponent(id)}`,
        updates,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    const records = readStoredAds();
    const existing = records.find((r) => r.id === id);

    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Advertisement not found',
        source: 'MOCK',
      };
    }

    const nextStart = updates.startDate ?? existing.startDate;
    const nextEnd = updates.endDate ?? existing.endDate;
    const nextActive = updates.isActive !== undefined ? updates.isActive : existing.isActive;

    if (nextEnd < nextStart) {
      return {
        success: false,
        statusCode: 400,
        error: 'Advertisement expiry date must be on or after the start date',
        source: 'MOCK',
      };
    }

    if ((updates.startDate || updates.endDate) && nextEnd < todayUtc) {
      return {
        success: false,
        statusCode: 400,
        error: 'Advertisement expiry date cannot be in the past',
        source: 'MOCK',
      };
    }

    if (nextActive && nextEnd < todayUtc) {
      return {
        success: false,
        statusCode: 400,
        error: 'Cannot activate an expired advertisement without extending its expiry date',
        source: 'MOCK',
      };
    }

    const targetPropId = updates.propertyId ?? existing.propertyId;
    const property = usePropertyStore
      .getState()
      .properties.find((p) => p.id === targetPropId);

    if (!property || property.listingStatus !== 'PUBLISHED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Only published, available properties can be advertised',
        source: 'MOCK',
      };
    }

    let nextBannerUrl = existing.bannerImageUrl;
    let nextBannerName = existing.bannerFileName;

    if (updates.bannerImageBase64 || updates.approvedMediaUrl) {
      const mediaCheck = isApprovedMediaInput(
        property,
        updates.bannerImageBase64,
        updates.approvedMediaUrl,
      );
      if (!mediaCheck.ok) {
        return {
          success: false,
          statusCode: 400,
          error: mediaCheck.error,
          source: 'MOCK',
        };
      }
      nextBannerUrl = mediaCheck.url;
      nextBannerName = updates.bannerFileName?.trim() || nextBannerName;
    }

    const updatedRecord: StoredAdvertisementRecord = {
      ...existing,
      title: updates.title?.trim() ?? existing.title,
      description: updates.description?.trim() ?? existing.description,
      propertyId: property.id,
      placement: updates.placement ?? existing.placement,
      bannerImageUrl: nextBannerUrl,
      bannerFileName: nextBannerName,
      startDate: nextStart,
      endDate: nextEnd,
      isActive: nextActive,
    };

    writeStoredAds(records.map((r) => (r.id === id ? updatedRecord : r)));
    return {
      success: true,
      message: 'Advertisement updated successfully',
      data: mapAdRecord(updatedRecord, property, todayUtc),
      source: 'MOCK',
    };
  },

  async deleteAdvertisement(
    id: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ id: string; removed: boolean }>> {
    if (!useMock) {
      return backendApiClient.delete<{ id: string; removed: boolean }>(
        `/marketing/advertisements/${encodeURIComponent(id)}`,
        { bypassMockGuard: true },
      );
    }

    const records = readStoredAds();
    if (!records.some((r) => r.id === id)) {
      return {
        success: false,
        statusCode: 404,
        error: 'Advertisement not found',
        source: 'MOCK',
      };
    }

    writeStoredAds(records.filter((r) => r.id !== id));
    return {
      success: true,
      message: 'Advertisement removed successfully',
      data: { id, removed: true },
      source: 'MOCK',
    };
  },
};
