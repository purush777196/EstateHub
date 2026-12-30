import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ENV_CONFIG } from '@/services/apiClient';
import {
  getViewTimestampForProperty,
  viewHistoryService,
  type ViewHistoryEntry,
} from '@/features/buyer/services/viewHistory.service';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';

export interface UseViewHistoryOptions {
  autoFetch?: boolean;
  limit?: number;
}

export function useViewHistory(options: UseViewHistoryOptions = {}) {
  const { autoFetch = false, limit } = options;
  const recentlyViewedIds = usePreferenceStore((s) => s.recentlyViewedIds);
  const storeProperties = usePropertyStore((s) => s.properties);

  const [apiEntries, setApiEntries] = useState<ViewHistoryEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mockEntries = useMemo(() => {
    const propertyMap = new Map(storeProperties.map((p) => [p.id, p]));
    const uniqueIds = Array.from(new Set(recentlyViewedIds));
    return uniqueIds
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
  }, [recentlyViewedIds, storeProperties]);

  const allEntries = useMemo(() => {
    if (!ENV_CONFIG.useMockApi && apiEntries !== null) {
      return apiEntries
        .filter((entry) => recentlyViewedIds.includes(entry.property.id))
        .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime());
    }
    return mockEntries;
  }, [apiEntries, mockEntries, recentlyViewedIds]);

  const entries = useMemo(
    () => (limit && limit > 0 ? allEntries.slice(0, limit) : allEntries),
    [allEntries, limit],
  );

  const refreshHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await viewHistoryService.getViewHistory();
    if (res.success && res.data) {
      setApiEntries(res.data.items);
    } else {
      setError(res.error || 'Failed to load viewing history.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (autoFetch && !ENV_CONFIG.useMockApi) {
      void refreshHistory();
    }
  }, [autoFetch, refreshHistory]);

  const recordPropertyView = useCallback(async (propertyId: string) => {
    const res = await viewHistoryService.recordView(propertyId);
    if (res.success && res.data && !ENV_CONFIG.useMockApi) {
      const recordedAt = res.data.viewedAt;
      setApiEntries((prev) => {
        if (!prev) return prev;
        const existing = prev.find((e) => e.property.id === propertyId);
        if (!existing) return prev;
        return [
          { ...existing, viewedAt: recordedAt },
          ...prev.filter((e) => e.property.id !== propertyId),
        ];
      });
    }
    return res.success;
  }, []);

  const removeHistoryEntry = useCallback(async (propertyId: string) => {
    const res = await viewHistoryService.removeEntry(propertyId);
    if (res.success) {
      setApiEntries((prev) =>
        prev ? prev.filter((entry) => entry.property.id !== propertyId) : prev,
      );
      toast.success('Removed from viewing history');
      return true;
    }
    toast.error(res.error || 'Failed to remove history entry');
    return false;
  }, []);

  const clearViewHistory = useCallback(async () => {
    const res = await viewHistoryService.clearHistory();
    if (res.success) {
      setApiEntries([]);
      toast.success('Viewing history cleared');
      return true;
    }
    toast.error(res.error || 'Failed to clear viewing history');
    return false;
  }, []);

  return {
    entries,
    totalCount: allEntries.length,
    loading,
    error,
    recordPropertyView,
    removeHistoryEntry,
    clearViewHistory,
    refreshHistory,
  };
}
