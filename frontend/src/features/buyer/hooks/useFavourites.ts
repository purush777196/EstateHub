import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ENV_CONFIG } from '@/services/apiClient';
import { favouritesService } from '@/features/buyer/services/favourites.service';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

export interface UseFavouritesOptions {
  autoFetch?: boolean;
}

export function useFavourites(options: UseFavouritesOptions = {}) {
  const { autoFetch = false } = options;
  const savedPropertyIds = usePreferenceStore((s) => s.savedPropertyIds);
  const storeProperties = usePropertyStore((s) => s.properties);

  const [apiFavourites, setApiFavourites] = useState<Property[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingMap, setPendingMap] = useState<Record<string, boolean>>({});
  const inFlightRef = useRef<Set<string>>(new Set());

  const mockFavourites = useMemo(() => {
    const propertyMap = new Map(storeProperties.map((item) => [item.id, item]));
    const uniqueIds = Array.from(new Set(savedPropertyIds));
    return uniqueIds
      .map((id) => propertyMap.get(id))
      .filter((item): item is Property => Boolean(item));
  }, [savedPropertyIds, storeProperties]);

  const favourites = useMemo(() => {
    if (!ENV_CONFIG.useMockApi && apiFavourites !== null) {
      return apiFavourites.filter((item) => savedPropertyIds.includes(item.id));
    }
    return mockFavourites;
  }, [apiFavourites, mockFavourites, savedPropertyIds]);

  const refreshFavourites = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await favouritesService.getFavourites();
    if (res.success && res.data) {
      setApiFavourites(res.data.items);
    } else {
      setError(res.error || 'Failed to load favourite properties.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (autoFetch && !ENV_CONFIG.useMockApi) {
      void refreshFavourites();
    }
  }, [autoFetch, refreshFavourites]);

  const isFavourite = useCallback(
    (propertyId: string) => savedPropertyIds.includes(propertyId),
    [savedPropertyIds],
  );

  const isPending = useCallback(
    (propertyId: string) => Boolean(pendingMap[propertyId]),
    [pendingMap],
  );

  const setPending = (propertyId: string, active: boolean) => {
    if (active) {
      inFlightRef.current.add(propertyId);
    } else {
      inFlightRef.current.delete(propertyId);
    }
    setPendingMap((prev) => {
      if (active) return { ...prev, [propertyId]: true };
      const next = { ...prev };
      delete next[propertyId];
      return next;
    });
  };

  const addFavourite = useCallback(
    async (propertyId: string): Promise<boolean> => {
      if (inFlightRef.current.has(propertyId)) {
        return false;
      }
      if (usePreferenceStore.getState().savedPropertyIds.includes(propertyId)) {
        toast.info('Property is already in your favourites');
        return false;
      }

      setPending(propertyId, true);
      const res = await favouritesService.addFavourite(propertyId);
      setPending(propertyId, false);

      if (res.success) {
        toast.success('Property saved to favourites');
        if (!ENV_CONFIG.useMockApi) {
          void refreshFavourites();
        }
        return true;
      }

      if (res.statusCode === 409) {
        toast.info(res.error || 'Property is already in your favourites');
        return false;
      }

      toast.error(res.error || 'Failed to save property to favourites');
      return false;
    },
    [refreshFavourites],
  );

  const removeFavourite = useCallback(async (propertyId: string): Promise<boolean> => {
    if (inFlightRef.current.has(propertyId)) {
      return false;
    }

    setPending(propertyId, true);
    const res = await favouritesService.removeFavourite(propertyId);
    setPending(propertyId, false);

    if (res.success) {
      setApiFavourites((prev) =>
        prev ? prev.filter((item) => item.id !== propertyId) : prev,
      );
      toast.success('Removed from saved properties');
      return true;
    }

    toast.error(res.error || 'Failed to remove property from favourites');
    return false;
  }, []);

  const toggleFavourite = useCallback(
    async (propertyId: string): Promise<boolean> => {
      if (usePreferenceStore.getState().savedPropertyIds.includes(propertyId)) {
        return removeFavourite(propertyId);
      }
      return addFavourite(propertyId);
    },
    [addFavourite, removeFavourite],
  );

  const count = !ENV_CONFIG.useMockApi && apiFavourites !== null
    ? favourites.length
    : savedPropertyIds.length;

  return {
    favourites,
    savedPropertyIds,
    count,
    loading,
    error,
    isFavourite,
    isPending,
    addFavourite,
    removeFavourite,
    toggleFavourite,
    refreshFavourites,
  };
}
