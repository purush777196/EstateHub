import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ENV_CONFIG } from '@/services/apiClient';
import { propertyService } from '@/services';
import {
  addUniqueCompareId,
  MAX_COMPARE_PROPERTIES,
} from '@/features/buyer/utils/comparisonUtils';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export interface UsePropertyComparisonOptions {
  autoFetchMissing?: boolean;
}

export function usePropertyComparison(options: UsePropertyComparisonOptions = {}) {
  const { autoFetchMissing = false } = options;
  const rawCompareIds = usePreferenceStore((s) => s.comparePropertyIds);
  const storeProperties = usePropertyStore((s) => s.properties);

  const [fetchedMap, setFetchedMap] = useState<Record<string, Property>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const comparePropertyIds = useMemo(
    () => Array.from(new Set(rawCompareIds)).slice(0, MAX_COMPARE_PROPERTIES),
    [rawCompareIds],
  );

  useEffect(() => {
    if (!autoFetchMissing || ENV_CONFIG.useMockApi || comparePropertyIds.length === 0) {
      return;
    }

    const storeMap = new Map(storeProperties.map((p) => [p.id, p]));
    const missingIds = comparePropertyIds.filter(
      (id) => !storeMap.has(id) && !fetchedMap[id],
    );
    if (missingIds.length === 0) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all(missingIds.map((id) => propertyService.getPropertyById(id, false)))
      .then((results) => {
        if (cancelled) return;
        const additions: Record<string, Property> = {};
        let firstError: string | null = null;
        for (const res of results) {
          if (res.success && res.data) {
            additions[res.data.id] = res.data;
          } else if (!firstError && res.error) {
            firstError = res.error;
          }
        }
        if (Object.keys(additions).length > 0) {
          setFetchedMap((prev) => ({ ...prev, ...additions }));
        }
        if (firstError) {
          setError(firstError);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Failed to load compared properties.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [autoFetchMissing, comparePropertyIds, fetchedMap, storeProperties]);

  const comparedProperties = useMemo(() => {
    const storeMap = new Map(storeProperties.map((p) => [p.id, p]));
    return comparePropertyIds
      .map((id) => fetchedMap[id] ?? storeMap.get(id))
      .filter((prop): prop is Property => Boolean(prop));
  }, [comparePropertyIds, fetchedMap, storeProperties]);

  const isCompared = useCallback(
    (propertyId: string) => comparePropertyIds.includes(propertyId),
    [comparePropertyIds],
  );

  const addToComparison = useCallback((propertyId: string): boolean => {
    const current = usePreferenceStore.getState().comparePropertyIds;
    const result = addUniqueCompareId(current, propertyId, MAX_COMPARE_PROPERTIES);

    if (result.duplicate) {
      toast.info('Property is already selected for comparison');
      return false;
    }

    if (result.limitReached) {
      toast.error(`You can compare up to ${MAX_COMPARE_PROPERTIES} properties at a time.`);
      return false;
    }

    usePreferenceStore.setState({ comparePropertyIds: result.nextIds });
    toast.success('Added to comparison list');
    return true;
  }, []);

  const removeFromComparison = useCallback((propertyId: string) => {
    usePreferenceStore.getState().removeCompareProperty(propertyId);
    toast.success('Removed from comparison list');
  }, []);

  const clearComparison = useCallback(() => {
    usePreferenceStore.getState().clearCompare();
    toast.success('Comparison list cleared');
  }, []);

  const toggleComparison = useCallback(
    (propertyId: string): boolean => {
      const current = usePreferenceStore.getState().comparePropertyIds;
      if (current.includes(propertyId)) {
        removeFromComparison(propertyId);
        return false;
      }
      return addToComparison(propertyId);
    },
    [addToComparison, removeFromComparison],
  );

  return {
    comparePropertyIds,
    comparedProperties,
    count: comparedProperties.length,
    maxCount: MAX_COMPARE_PROPERTIES,
    loading,
    error,
    isCompared,
    addToComparison,
    removeFromComparison,
    clearComparison,
    toggleComparison,
  };
}
