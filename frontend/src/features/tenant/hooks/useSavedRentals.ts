import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ENV_CONFIG } from '@/services/apiClient';
import {
  savedRentalsService,
  type SavedRentalItem,
} from '@/features/tenant/services/savedRentals.service';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';

export interface UseSavedRentalsOptions {
  autoFetch?: boolean;
}

export function useSavedRentals(options: UseSavedRentalsOptions = {}) {
  const { autoFetch = false } = options;
  const savedPropertyIds = usePreferenceStore((s) => s.savedPropertyIds);
  const storeProperties = usePropertyStore((s) => s.properties);

  const [apiRentals, setApiRentals] = useState<SavedRentalItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingMap, setPendingMap] = useState<Record<string, boolean>>({});
  const inFlightRef = useRef<Set<string>>(new Set());

  const mockRentals = useMemo(() => {
    const propertyMap = new Map(storeProperties.map((p) => [p.id, p]));
    const uniqueIds = Array.from(new Set(savedPropertyIds));
    return uniqueIds
      .map((id) => propertyMap.get(id))
      .filter((prop): prop is NonNullable<typeof prop> =>
        Boolean(prop && prop.intent === 'RENT'),
      )
      .map((prop): SavedRentalItem => ({
        ...prop,
        isAvailable: prop.listingStatus === 'PUBLISHED',
      }));
  }, [savedPropertyIds, storeProperties]);

  const savedRentals = useMemo(() => {
    if (!ENV_CONFIG.useMockApi && apiRentals !== null) {
      return apiRentals.filter((item) => savedPropertyIds.includes(item.id));
    }
    return mockRentals;
  }, [apiRentals, mockRentals, savedPropertyIds]);

  const refreshSavedRentals = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await savedRentalsService.listSavedRentals();
    if (res.success && res.data) {
      setApiRentals(res.data.items);
    } else {
      setError(res.error || 'Failed to load saved rentals.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (autoFetch && !ENV_CONFIG.useMockApi) {
      void refreshSavedRentals();
    }
  }, [autoFetch, refreshSavedRentals]);

  const isSaved = useCallback(
    (propertyId: string) => savedPropertyIds.includes(propertyId),
    [savedPropertyIds],
  );

  const isPending = useCallback(
    (propertyId: string) => Boolean(pendingMap[propertyId]),
    [pendingMap],
  );

  const setPending = (propertyId: string, active: boolean) => {
    if (active) inFlightRef.current.add(propertyId);
    else inFlightRef.current.delete(propertyId);
    setPendingMap((prev) => {
      if (active) return { ...prev, [propertyId]: true };
      const next = { ...prev };
      delete next[propertyId];
      return next;
    });
  };

  const saveRental = useCallback(
    async (propertyId: string): Promise<boolean> => {
      if (inFlightRef.current.has(propertyId)) return false;
      if (usePreferenceStore.getState().savedPropertyIds.includes(propertyId)) {
        toast.info('Rental property is already saved.');
        return false;
      }

      setPending(propertyId, true);
      const res = await savedRentalsService.saveRental(propertyId);
      setPending(propertyId, false);

      if (res.success) {
        toast.success(res.message || 'Rental property saved.');
        if (!ENV_CONFIG.useMockApi) {
          void refreshSavedRentals();
        }
        return true;
      }

      if (res.statusCode === 409) {
        toast.info(res.error || 'Rental property is already saved.');
        return false;
      }

      toast.error(res.error || 'Failed to save rental property.');
      return false;
    },
    [refreshSavedRentals],
  );

  const removeSavedRental = useCallback(async (propertyId: string): Promise<boolean> => {
    if (inFlightRef.current.has(propertyId)) return false;

    setPending(propertyId, true);
    const res = await savedRentalsService.removeSavedRental(propertyId);
    setPending(propertyId, false);

    if (res.success) {
      setApiRentals((prev) =>
        prev ? prev.filter((item) => item.id !== propertyId) : prev,
      );
      toast.success(res.message || 'Removed from saved rentals.');
      return true;
    }

    toast.error(res.error || 'Failed to remove saved rental.');
    return false;
  }, []);

  const toggleSaveRental = useCallback(
    async (propertyId: string): Promise<boolean> => {
      if (usePreferenceStore.getState().savedPropertyIds.includes(propertyId)) {
        return removeSavedRental(propertyId);
      }
      return saveRental(propertyId);
    },
    [removeSavedRental, saveRental],
  );

  return {
    savedRentals,
    count: savedRentals.length,
    loading,
    error,
    isSaved,
    isPending,
    saveRental,
    removeSavedRental,
    toggleSaveRental,
    refreshSavedRentals,
  };
}
