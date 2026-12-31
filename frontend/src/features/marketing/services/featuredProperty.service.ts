import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export type FeaturedSlotStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED';

export interface FeaturedPropertyEntry {
  id: string;
  propertyId: string;
  title: string;
  slug?: string;
  category: string;
  listingType?: string;
  propertyStatus: string;
  price: number;
  city: string;
  locality: string;
  imageUrl: string | null;
  startDate: string;
  endDate: string;
  priority: number;
  note?: string | null;
  status: FeaturedSlotStatus;
  managedBy?: string;
  createdAt?: string;
}

export interface FeaturedPropertiesPayload {
  items: FeaturedPropertyEntry[];
  count: number;
  summary: {
    activeCount: number;
    scheduledCount: number;
    expiredCount: number;
    totalNonExpired: number;
  };
}

export const featurePropertyFormSchema = z
  .object({
    propertyId: z.string().trim().min(1, 'Please select an eligible property'),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be YYYY-MM-DD'),
    priority: z.coerce
      .number({ invalid_type_error: 'Display priority must be a valid number' })
      .int('Display priority must be a whole number')
      .min(1, 'Priority must be at least 1')
      .max(100, 'Priority cannot exceed 100'),
    note: z.string().trim().max(240, 'Note cannot exceed 240 characters').optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Expiry date must be on or after the start date',
    path: ['endDate'],
  });

export type FeaturePropertyFormValues = z.infer<typeof featurePropertyFormSchema>;

const STORAGE_KEY = 'estatehub_featured_property_slots_v1';

interface StoredFeaturedSlot {
  id: string;
  propertyId: string;
  startDate: string;
  endDate: string;
  priority: number;
  note?: string;
  managedBy?: string;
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

export function computeFeaturedStatus(
  startDate: string,
  endDate: string,
  todayUtc = getTodayUtc(),
): FeaturedSlotStatus {
  if (endDate < todayUtc) {
    return 'EXPIRED';
  }
  if (startDate > todayUtc) {
    return 'SCHEDULED';
  }
  return 'ACTIVE';
}

function hasDateOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA <= endB && startB <= endA;
}

function seedInitialSlots(properties: Property[]): StoredFeaturedSlot[] {
  const defaultStart = offsetIsoDays(-2);
  const defaultEnd = offsetIsoDays(30);
  return properties
    .filter((p) => p.listingStatus === 'PUBLISHED' && p.isFeatured)
    .map((p, index) => ({
      id: `feat-${p.id}`,
      propertyId: p.id,
      startDate: defaultStart,
      endDate: defaultEnd,
      priority: index + 1,
      managedBy: 'Neha Marketing',
      createdAt: new Date().toISOString(),
    }));
}

function readStoredSlots(): StoredFeaturedSlot[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as StoredFeaturedSlot[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors in restricted test environments.
  }

  const seeded = seedInitialSlots(usePropertyStore.getState().properties);
  writeStoredSlots(seeded);
  return seeded;
}

function writeStoredSlots(slots: StoredFeaturedSlot[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
  } catch {
    // Ignore storage write errors.
  }
}

function syncStorePropertyFeaturedFlag(propertyId: string, slots: StoredFeaturedSlot[]): void {
  const todayUtc = getTodayUtc();
  const hasActive = slots.some(
    (slot) =>
      slot.propertyId === propertyId &&
      computeFeaturedStatus(slot.startDate, slot.endDate, todayUtc) === 'ACTIVE',
  );
  const prop = usePropertyStore.getState().properties.find((p) => p.id === propertyId);
  if (prop && prop.isFeatured !== hasActive) {
    usePropertyStore.getState().toggleFeaturedProperty(propertyId, hasActive);
  }
}

const STATUS_ORDER: Record<FeaturedSlotStatus, number> = {
  ACTIVE: 0,
  SCHEDULED: 1,
  EXPIRED: 2,
};

function mapSlotToEntry(
  slot: StoredFeaturedSlot,
  property: Property,
  todayUtc = getTodayUtc(),
): FeaturedPropertyEntry {
  return {
    id: slot.id,
    propertyId: property.id,
    title: property.title,
    slug: property.slug,
    category: property.category,
    listingType: property.intent,
    propertyStatus: property.listingStatus,
    price: property.price,
    city: property.city,
    locality: property.locality,
    imageUrl: property.images[0] ?? null,
    startDate: slot.startDate,
    endDate: slot.endDate,
    priority: slot.priority,
    note: slot.note ?? null,
    status: computeFeaturedStatus(slot.startDate, slot.endDate, todayUtc),
    managedBy: slot.managedBy ?? 'Marketing Manager',
    createdAt: slot.createdAt,
  };
}

export const featuredPropertyService = {
  async listFeaturedProperties(
    params: { status?: FeaturedSlotStatus; search?: string; includeExpired?: boolean } = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<FeaturedPropertiesPayload>> {
    if (!useMock) {
      const qs = new URLSearchParams();
      if (params.status) qs.set('status', params.status);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      if (params.includeExpired !== undefined) {
        qs.set('includeExpired', String(params.includeExpired));
      }
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      return backendApiClient.get<FeaturedPropertiesPayload>(
        `/marketing/featured-properties${querySuffix}`,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    const slots = readStoredSlots();
    const properties = usePropertyStore.getState().properties;
    const propertyMap = new Map(properties.map((p) => [p.id, p]));
    const includeExpired = params.includeExpired === true || params.status === 'EXPIRED';
    const search = params.search?.trim().toLowerCase() ?? '';

    const entries = slots
      .map((slot) => {
        const property = propertyMap.get(slot.propertyId);
        if (!property) return null;
        if (property.listingStatus !== 'PUBLISHED' && !includeExpired) return null;
        return mapSlotToEntry(slot, property, todayUtc);
      })
      .filter((item): item is FeaturedPropertyEntry => item !== null);

    const activeCount = entries.filter((i) => i.status === 'ACTIVE').length;
    const scheduledCount = entries.filter((i) => i.status === 'SCHEDULED').length;
    const expiredCount = entries.filter((i) => i.status === 'EXPIRED').length;

    const filtered = entries
      .filter((item) => {
        if (!includeExpired && item.status === 'EXPIRED') return false;
        if (params.status && item.status !== params.status) return false;
        if (search) {
          const text = `${item.title} ${item.city} ${item.locality} ${item.category}`.toLowerCase();
          if (!text.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const statusDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        if (statusDiff !== 0) return statusDiff;
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.startDate.localeCompare(b.startDate);
      });

    return {
      success: true,
      message: 'Featured properties fetched',
      data: {
        items: filtered,
        count: filtered.length,
        summary: {
          activeCount,
          scheduledCount,
          expiredCount,
          totalNonExpired: activeCount + scheduledCount,
        },
      },
      source: 'MOCK',
    };
  },

  async addFeaturedProperty(
    values: FeaturePropertyFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<FeaturedPropertyEntry>> {
    const parsed = featurePropertyFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid featured property details',
        source: 'MOCK',
      };
    }

    if (!useMock) {
      return backendApiClient.post<FeaturedPropertyEntry>(
        '/marketing/featured-properties',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    if (parsed.data.endDate < todayUtc) {
      return {
        success: false,
        statusCode: 400,
        error: 'Expiry date cannot be in the past',
        source: 'MOCK',
      };
    }

    const property = usePropertyStore
      .getState()
      .properties.find((p) => p.id === parsed.data.propertyId);

    if (!property) {
      return {
        success: false,
        statusCode: 404,
        error: 'Selected property was not found',
        source: 'MOCK',
      };
    }

    if (property.listingStatus !== 'PUBLISHED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Only published, available properties can be added to featured listings',
        source: 'MOCK',
      };
    }

    const existingSlots = readStoredSlots();
    const overlapping = existingSlots.some(
      (slot) =>
        slot.propertyId === property.id &&
        hasDateOverlap(
          parsed.data.startDate,
          parsed.data.endDate,
          slot.startDate,
          slot.endDate,
        ),
    );

    if (overlapping) {
      return {
        success: false,
        statusCode: 409,
        error: 'Property already has an overlapping featured period for the selected dates',
        source: 'MOCK',
      };
    }

    const newSlot: StoredFeaturedSlot = {
      id: `feat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      propertyId: property.id,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      priority: parsed.data.priority,
      note: parsed.data.note || undefined,
      managedBy: useAuthStore.getState().currentUser?.name ?? 'Marketing Manager',
      createdAt: new Date().toISOString(),
    };

    const nextSlots = [newSlot, ...existingSlots];
    writeStoredSlots(nextSlots);
    syncStorePropertyFeaturedFlag(property.id, nextSlots);

    return {
      success: true,
      message: 'Property added to featured listings',
      data: mapSlotToEntry(newSlot, property, todayUtc),
      source: 'MOCK',
    };
  },

  async updateFeaturedProperty(
    id: string,
    updates: Partial<Pick<FeaturePropertyFormValues, 'startDate' | 'endDate' | 'priority' | 'note'>>,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<FeaturedPropertyEntry>> {
    if (!useMock) {
      return backendApiClient.patch<FeaturedPropertyEntry>(
        `/marketing/featured-properties/${encodeURIComponent(id)}`,
        updates,
        { bypassMockGuard: true },
      );
    }

    const todayUtc = getTodayUtc();
    const slots = readStoredSlots();
    const target = slots.find((slot) => slot.id === id);

    if (!target) {
      return {
        success: false,
        statusCode: 404,
        error: 'Featured property listing not found',
        source: 'MOCK',
      };
    }

    const nextStart = updates.startDate ?? target.startDate;
    const nextEnd = updates.endDate ?? target.endDate;
    const nextPriority = updates.priority ?? target.priority;
    const nextNote = updates.note !== undefined ? updates.note.trim() || undefined : target.note;

    if (nextEnd < nextStart) {
      return {
        success: false,
        statusCode: 400,
        error: 'Expiry date must be on or after the start date',
        source: 'MOCK',
      };
    }

    if ((updates.startDate || updates.endDate) && nextEnd < todayUtc) {
      return {
        success: false,
        statusCode: 400,
        error: 'Expiry date cannot be in the past',
        source: 'MOCK',
      };
    }

    const overlapping = slots.some(
      (slot) =>
        slot.id !== id &&
        slot.propertyId === target.propertyId &&
        hasDateOverlap(nextStart, nextEnd, slot.startDate, slot.endDate),
    );

    if (overlapping) {
      return {
        success: false,
        statusCode: 409,
        error: 'Updated dates overlap with another featured schedule for this property',
        source: 'MOCK',
      };
    }

    const property = usePropertyStore
      .getState()
      .properties.find((p) => p.id === target.propertyId);

    if (!property || property.listingStatus !== 'PUBLISHED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Only published, available properties can be featured',
        source: 'MOCK',
      };
    }

    const updatedSlot: StoredFeaturedSlot = {
      ...target,
      startDate: nextStart,
      endDate: nextEnd,
      priority: nextPriority,
      note: nextNote,
    };

    const nextSlots = slots.map((slot) => (slot.id === id ? updatedSlot : slot));
    writeStoredSlots(nextSlots);
    syncStorePropertyFeaturedFlag(target.propertyId, nextSlots);

    return {
      success: true,
      message: 'Featured property schedule updated',
      data: mapSlotToEntry(updatedSlot, property, todayUtc),
      source: 'MOCK',
    };
  },

  async removeFeaturedProperty(
    id: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ id: string; propertyId: string; removed: boolean }>> {
    if (!useMock) {
      return backendApiClient.delete<{ id: string; propertyId: string; removed: boolean }>(
        `/marketing/featured-properties/${encodeURIComponent(id)}`,
        { bypassMockGuard: true },
      );
    }

    const slots = readStoredSlots();
    const target = slots.find((slot) => slot.id === id);

    if (!target) {
      return {
        success: false,
        statusCode: 404,
        error: 'Featured property listing not found',
        source: 'MOCK',
      };
    }

    const nextSlots = slots.filter((slot) => slot.id !== id);
    writeStoredSlots(nextSlots);
    syncStorePropertyFeaturedFlag(target.propertyId, nextSlots);

    return {
      success: true,
      message: 'Property removed from featured listings',
      data: {
        id,
        propertyId: target.propertyId,
        removed: true,
      },
      source: 'MOCK',
    };
  },

  /**
   * Resolves active featured properties for the homepage showcase, ordered by display
   * priority and automatically excluding expired, scheduled, or non-published listings.
   */
  getHomepageFeaturedProperties(publishedProperties: Property[], limit = 6): Property[] {
    const todayUtc = getTodayUtc();
    let storedRaw: string | null = null;
    try {
      storedRaw = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      storedRaw = null;
    }

    if (storedRaw === null) {
      return publishedProperties.filter((p) => p.isFeatured).slice(0, limit);
    }

    let slots: StoredFeaturedSlot[] = [];
    try {
      const parsed = JSON.parse(storedRaw);
      slots = Array.isArray(parsed) ? parsed : [];
    } catch {
      slots = [];
    }

    const publishedMap = new Map(
      publishedProperties
        .filter((p) => p.listingStatus === 'PUBLISHED')
        .map((p) => [p.id, p]),
    );

    const activePriorityByProperty = new Map<string, number>();
    const propertiesWithSlots = new Set<string>();

    for (const slot of slots) {
      propertiesWithSlots.add(slot.propertyId);
      if (computeFeaturedStatus(slot.startDate, slot.endDate, todayUtc) === 'ACTIVE') {
        const existingPriority = activePriorityByProperty.get(slot.propertyId);
        if (existingPriority === undefined || slot.priority < existingPriority) {
          activePriorityByProperty.set(slot.propertyId, slot.priority);
        }
      }
    }

    const activeFromSlots = [...activePriorityByProperty.entries()]
      .sort((a, b) => a[1] - b[1])
      .map(([propertyId]) => publishedMap.get(propertyId))
      .filter((prop): prop is Property => Boolean(prop));

    const unmanagedFeatured = publishedProperties.filter(
      (p) => p.isFeatured && !propertiesWithSlots.has(p.id),
    );

    return [...activeFromSlots, ...unmanagedFeatured].slice(0, limit);
  },
};
