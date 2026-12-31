import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  DEFAULT_RENTAL_FILTERS,
  rentalSearchService,
  type RentalFilterValues,
  type RentalSortOption,
} from '@/features/tenant/services/rentalSearch.service';
import type { PaginationMeta } from '@/services/apiClient';
import type { Property } from '@/types';

export function useRentalSearch(pageSize = 9) {
  const [filters, setFilters] = useState<RentalFilterValues>(DEFAULT_RENTAL_FILTERS);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Property[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: pageSize,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRental, setSelectedRental] = useState<Property | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const runSearch = useCallback(
    async (activeFilters: RentalFilterValues, targetPage: number) => {
      setLoading(true);
      setError(null);
      const res = await rentalSearchService.searchRentals({
        ...activeFilters,
        page: targetPage,
        limit: pageSize,
      });

      if (res.success && res.data) {
        setItems(res.data);
        setPagination(
          res.pagination ?? {
            page: targetPage,
            limit: pageSize,
            total: res.data.length,
            totalPages: res.data.length === 0 ? 0 : 1,
          },
        );
      } else {
        setError(res.error || 'Failed to load rental properties.');
        setItems([]);
      }
      setLoading(false);
    },
    [pageSize],
  );

  useEffect(() => {
    void runSearch(filters, page);
  }, [filters, page, runSearch]);

  const applyFilters = useCallback((nextFilters: RentalFilterValues) => {
    setPage(1);
    setFilters(nextFilters);
  }, []);

  const updateKeyword = useCallback((q: string) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, q }));
  }, []);

  const updateSortBy = useCallback((sortBy: RentalSortOption) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, sortBy }));
  }, []);

  const resetFilters = useCallback(() => {
    setPage(1);
    setFilters(DEFAULT_RENTAL_FILTERS);
  }, []);

  const openRentalDetails = useCallback(async (propertyId: string) => {
    setDetailLoading(true);
    const res = await rentalSearchService.getRentalById(propertyId);
    setDetailLoading(false);

    if (res.success && res.data) {
      setSelectedRental(res.data);
      return res.data;
    }

    toast.error(res.error || 'Unable to load rental property details.');
    return null;
  }, []);

  const closeRentalDetails = useCallback(() => {
    setSelectedRental(null);
  }, []);

  return {
    filters,
    page,
    setPage,
    items,
    pagination,
    loading,
    error,
    selectedRental,
    detailLoading,
    applyFilters,
    updateKeyword,
    updateSortBy,
    resetFilters,
    openRentalDetails,
    closeRentalDetails,
    retry: () => void runSearch(filters, page),
  };
}
