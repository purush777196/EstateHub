import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  isEligibleToCancelVisit,
  isEligibleToRescheduleVisit,
  visitsService,
  type BuyerVisitRecord,
  type RescheduleVisitInput,
  type ScheduleVisitInput,
} from '@/features/buyer/services/visits.service';

export type VisitFilterTab = 'ALL' | 'UPCOMING' | 'COMPLETED';

export function useBuyerVisits() {
  const [visits, setVisits] = useState<BuyerVisitRecord[]>([]);
  const [activeTab, setActiveTab] = useState<VisitFilterTab>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchVisits = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await visitsService.listVisits();
    if (res.success && res.data) {
      setVisits(res.data.items);
    } else {
      setError(res.error || 'Failed to load scheduled visits.');
      setVisits([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchVisits();
  }, [fetchVisits]);

  const upcomingVisits = useMemo(
    () =>
      visits.filter((v) =>
        ['REQUESTED', 'CONFIRMED', 'RESCHEDULED'].includes(v.status),
      ),
    [visits],
  );

  const completedHistoryVisits = useMemo(
    () =>
      visits.filter((v) => v.status === 'COMPLETED' || v.status === 'CANCELLED'),
    [visits],
  );

  const filteredVisits = useMemo(() => {
    if (activeTab === 'UPCOMING') return upcomingVisits;
    if (activeTab === 'COMPLETED') return completedHistoryVisits;
    return visits;
  }, [activeTab, completedHistoryVisits, upcomingVisits, visits]);

  const scheduleVisit = useCallback(
    async (input: ScheduleVisitInput): Promise<BuyerVisitRecord | null> => {
      const res = await visitsService.scheduleVisit(input);
      if (res.success && res.data) {
        toast.success(
          res.message || 'Visit request sent. Awaiting seller or agent confirmation.',
        );
        await fetchVisits();
        return res.data;
      }
      toast.error(res.error || 'Unable to schedule property visit.');
      return null;
    },
    [fetchVisits],
  );

  const rescheduleVisit = useCallback(
    async (visitId: string, input: RescheduleVisitInput): Promise<boolean> => {
      const res = await visitsService.rescheduleVisit(visitId, input);
      if (res.success) {
        toast.success(
          res.message || 'Visit rescheduled. Awaiting seller or agent confirmation.',
        );
        await fetchVisits();
        return true;
      }
      toast.error(res.error || 'Unable to reschedule property visit.');
      return false;
    },
    [fetchVisits],
  );

  const cancelVisit = useCallback(
    async (visitId: string, reason?: string): Promise<boolean> => {
      const res = await visitsService.cancelVisit(visitId, reason);
      if (res.success) {
        toast.success(res.message || 'Property visit cancelled.');
        await fetchVisits();
        return true;
      }
      toast.error(res.error || 'Unable to cancel property visit.');
      return false;
    },
    [fetchVisits],
  );

  return {
    visits,
    filteredVisits,
    upcomingCount: upcomingVisits.length,
    completedCount: completedHistoryVisits.length,
    activeTab,
    setActiveTab,
    loading,
    error,
    fetchVisits,
    scheduleVisit,
    rescheduleVisit,
    cancelVisit,
    isEligibleToCancel: isEligibleToCancelVisit,
    isEligibleToReschedule: isEligibleToRescheduleVisit,
  };
}
