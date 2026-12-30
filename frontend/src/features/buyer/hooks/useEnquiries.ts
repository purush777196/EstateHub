import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  enquiriesService,
  type BuyerEnquiryRecord,
  type BuyerEnquiryStatus,
  type CreateEnquiryInput,
} from '@/features/buyer/services/enquiries.service';

export function useEnquiries(initialStatus: 'ALL' | BuyerEnquiryStatus = 'ALL') {
  const [enquiries, setEnquiries] = useState<BuyerEnquiryRecord[]>([]);
  const [selectedEnquiry, setSelectedEnquiry] = useState<BuyerEnquiryRecord | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BuyerEnquiryStatus>(initialStatus);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchEnquiries = useCallback(
    async (q = search, status = statusFilter) => {
      setLoading(true);
      setError(null);
      const res = await enquiriesService.listEnquiries({ q, status });
      if (res.success && res.data) {
        setEnquiries(res.data.items);
      } else {
        setError(res.error || 'Failed to load enquiries.');
        setEnquiries([]);
      }
      setLoading(false);
    },
    [search, statusFilter],
  );

  useEffect(() => {
    void fetchEnquiries(search, statusFilter);
  }, [fetchEnquiries, search, statusFilter]);

  const submitEnquiry = useCallback(
    async (input: CreateEnquiryInput): Promise<BuyerEnquiryRecord | null> => {
      setSubmitting(true);
      const res = await enquiriesService.createEnquiry(input);
      setSubmitting(false);

      if (res.success && res.data) {
        toast.success(res.message || 'Enquiry sent successfully.');
        await fetchEnquiries(search, statusFilter);
        return res.data;
      }

      toast.error(res.error || 'Failed to send enquiry.');
      return null;
    },
    [fetchEnquiries, search, statusFilter],
  );

  const openEnquiryDetails = useCallback(async (enquiryId: string) => {
    setDetailLoading(true);
    const res = await enquiriesService.getEnquiryById(enquiryId);
    setDetailLoading(false);

    if (res.success && res.data) {
      setSelectedEnquiry(res.data);
      return res.data;
    }

    toast.error(res.error || 'Failed to load enquiry details.');
    return null;
  }, []);

  const closeEnquiryDetails = useCallback(() => {
    setSelectedEnquiry(null);
  }, []);

  const resetFilters = useCallback(() => {
    setSearch('');
    setStatusFilter('ALL');
  }, []);

  return {
    enquiries,
    selectedEnquiry,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    loading,
    detailLoading,
    submitting,
    error,
    fetchEnquiries,
    submitEnquiry,
    openEnquiryDetails,
    closeEnquiryDetails,
    resetFilters,
  };
}
