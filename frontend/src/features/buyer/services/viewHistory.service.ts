import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { mapBackendPropertyToUi, type BackendPropertyRecord } from '@/services';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export interface ViewHistoryEntry {
  property: Property;
  viewedAt: string;
}

export interface ViewHistoryListPayload {
  items: ViewHistoryEntry[];
  count: number;
}

interface BackendViewHistoryItem extends BackendPropertyRecord {
  viewedAt?: string;
}

interface BackendViewHistoryResponse {
  items: BackendViewHistoryItem[];
  count: number;
}

const VIEW_TIMESTAMPS_STORAGE_KEY = 'estatehub-view-history-timestamps';
const MAX_VIEW_HISTORY = 12;

let inMemoryTimestamps: Record<string, string> = {};

export function readTimestampMap(): Record<string, string> {
  if (typeof window === 'undefined') return inMemoryTimestamps;
  try {
    const raw = window.localStorage.getItem(VIEW_TIMESTAMPS_STORAGE_KEY);
    if (!raw) return inMemoryTimestamps;
    const parsed = JSON.parse(raw) as Record<string, string>;
    inMemoryTimestamps = parsed;
    return parsed;
  } catch {
    return inMemoryTimestamps;
  }
}

function writeTimestampMap(map: Record<string, string>) {
  inMemoryTimestamps = map;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIEW_TIMESTAMPS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function getViewTimestampForProperty(
  propertyId: string,
  indexFallback = 0,
): string {
  const map = readTimestampMap();
  if (map[propertyId]) return map[propertyId];
  const fallback = new Date(Date.now() - indexFallback * 60_000).toISOString();
  writeTimestampMap({ ...map, [propertyId]: fallback });
  return fallback;
}

function upsertStoreViewHistory(propertyId: string, viewedAt: string) {
  const current = usePreferenceStore.getState().recentlyViewedIds;
  const nextIds = [propertyId, ...current.filter((id) => id !== propertyId)].slice(
    0,
    MAX_VIEW_HISTORY,
  );
  usePreferenceStore.setState({ recentlyViewedIds: nextIds });

  const map = readTimestampMap();
  writeTimestampMap({ ...map, [propertyId]: viewedAt });
}

function removeFromStoreViewHistory(propertyId: string) {
  const current = usePreferenceStore.getState().recentlyViewedIds;
  usePreferenceStore.setState({
    recentlyViewedIds: current.filter((id) => id !== propertyId),
  });
  const map = { ...readTimestampMap() };
  delete map[propertyId];
  writeTimestampMap(map);
}

function clearStoreViewHistory() {
  usePreferenceStore.setState({ recentlyViewedIds: [] });
  writeTimestampMap({});
}

export const viewHistoryService = {
  async getViewHistory(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<ViewHistoryListPayload>> {
    if (!useMock) {
      const res = await backendApiClient.get<BackendViewHistoryResponse>(
        '/buyer/view-history',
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

      const timestamps: Record<string, string> = {};
      const items: ViewHistoryEntry[] = res.data.items
        .map((raw, idx) => {
          const property = mapBackendPropertyToUi(raw);
          const viewedAt = raw.viewedAt ?? new Date(Date.now() - idx * 1000).toISOString();
          timestamps[property.id] = viewedAt;
          return { property, viewedAt };
        })
        .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime());

      usePreferenceStore.setState({
        recentlyViewedIds: items.map((entry) => entry.property.id),
      });
      writeTimestampMap(timestamps);

      return {
        success: true,
        message: res.message,
        data: {
          items,
          count: typeof res.data.count === 'number' ? res.data.count : items.length,
        },
        source: 'API',
      };
    }

    const uniqueIds = Array.from(new Set(usePreferenceStore.getState().recentlyViewedIds));
    const propertyMap = new Map(
      usePropertyStore.getState().properties.map((prop) => [prop.id, prop]),
    );

    const items = uniqueIds
      .map((id, idx): ViewHistoryEntry | null => {
        const property = propertyMap.get(id);
        if (!property) return null;
        return {
          property,
          viewedAt: getViewTimestampForProperty(id, idx),
        };
      })
      .filter((entry): entry is ViewHistoryEntry => Boolean(entry))
      .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime());

    return {
      success: true,
      data: {
        items,
        count: items.length,
      },
      source: 'MOCK',
    };
  },

  async recordView(
    propertyId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ propertyId: string; viewedAt: string }>> {
    const viewedAt = new Date().toISOString();

    if (!useMock) {
      const res = await backendApiClient.post<{ propertyId: string; viewedAt?: string }>(
        `/buyer/view-history/${encodeURIComponent(propertyId)}`,
        undefined,
        { bypassMockGuard: true },
      );
      if (!res.success) {
        return {
          success: false,
          statusCode: res.statusCode,
          error: res.error ?? 'Failed to record property view',
          errors: res.errors,
          source: 'API',
        };
      }
      const recordedAt = res.data?.viewedAt ?? viewedAt;
      upsertStoreViewHistory(propertyId, recordedAt);
      return {
        success: true,
        statusCode: res.statusCode,
        message: res.message,
        data: { propertyId, viewedAt: recordedAt },
        source: 'API',
      };
    }

    upsertStoreViewHistory(propertyId, viewedAt);
    return {
      success: true,
      data: { propertyId, viewedAt },
      source: 'MOCK',
    };
  },

  async removeEntry(
    propertyId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ propertyId: string }>> {
    if (!useMock) {
      const res = await backendApiClient.delete<{ propertyId: string }>(
        `/buyer/view-history/${encodeURIComponent(propertyId)}`,
        { bypassMockGuard: true },
      );
      if (!res.success) {
        return {
          success: false,
          statusCode: res.statusCode,
          error: res.error ?? 'Failed to remove view history entry',
          errors: res.errors,
          source: 'API',
        };
      }
    }

    removeFromStoreViewHistory(propertyId);
    return {
      success: true,
      data: { propertyId },
      message: 'Removed from viewing history',
      source: useMock ? 'MOCK' : 'API',
    };
  },

  async clearHistory(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<{ clearedCount: number }>> {
    const previousCount = usePreferenceStore.getState().recentlyViewedIds.length;

    if (!useMock) {
      const res = await backendApiClient.delete<{ clearedCount?: number }>(
        '/buyer/view-history',
        { bypassMockGuard: true },
      );
      if (!res.success) {
        return {
          success: false,
          statusCode: res.statusCode,
          error: res.error ?? 'Failed to clear viewing history',
          errors: res.errors,
          source: 'API',
        };
      }
      clearStoreViewHistory();
      return {
        success: true,
        data: { clearedCount: res.data?.clearedCount ?? previousCount },
        message: res.message ?? 'Viewing history cleared',
        source: 'API',
      };
    }

    clearStoreViewHistory();
    return {
      success: true,
      data: { clearedCount: previousCount },
      message: 'Viewing history cleared',
      source: 'MOCK',
    };
  },
};
