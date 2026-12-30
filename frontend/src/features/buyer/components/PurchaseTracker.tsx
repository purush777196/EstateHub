import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, FileCheck2, IndianRupee, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/common';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  ProgressBar,
  Select,
  Skeleton,
  StatusBadge,
} from '@/components/ui';
import {
  purchasesService,
  type BuyerPurchaseRecord,
} from '@/features/buyer/services/purchases.service';
import { formatINR } from '@/utils';

export interface PurchaseTrackerProps {
  selectedPurchaseId?: string | null;
  onSelectPurchase?: (purchaseId: string) => void;
}

export const PurchaseTracker: React.FC<PurchaseTrackerProps> = ({
  selectedPurchaseId,
  onSelectPurchase,
}) => {
  const [purchases, setPurchases] = useState<BuyerPurchaseRecord[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await purchasesService.listPurchases();
    if (res.success && res.data) {
      setPurchases(res.data.items);
      if (res.data.items.length > 0) {
        setActiveId((prev) => prev || res.data!.items[0].id);
      }
    } else {
      setError(res.error || 'Failed to load purchase tracking details.');
      setPurchases([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadPurchases();
  }, [loadPurchases]);

  useEffect(() => {
    if (selectedPurchaseId) {
      setActiveId(selectedPurchaseId);
    }
  }, [selectedPurchaseId]);

  const activePurchase =
    purchases.find((p) => p.id === activeId) ?? purchases[0] ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Purchase Tracking"
        subtitle="Track booking confirmation, documentation checklist, and payment milestone timeline."
        actions={
          purchases.length > 1 && activePurchase ? (
            <Select
              aria-label="Select property purchase"
              value={activePurchase.id}
              onChange={(e) => {
                setActiveId(e.target.value);
                onSelectPurchase?.(e.target.value);
              }}
              className="sm:w-72"
            >
              {purchases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.propertyTitle}
                </option>
              ))}
            </Select>
          ) : undefined
        }
      />

      {loading ? (
        <div className="grid gap-6 md:grid-cols-2" aria-label="Loading purchase tracker">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : error ? (
        <ErrorState
          title="Purchase Tracker Unavailable"
          message={error}
          onRetry={() => void loadPurchases()}
        />
      ) : !activePurchase ? (
        <EmptyState
          title="No active property purchases"
          description="Accepted purchase offers will appear here with booking confirmation, document checklists, and payment milestones."
        />
      ) : (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#059669] uppercase">
                  {activePurchase.propertyCity}
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {activePurchase.propertyTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  Seller: {activePurchase.sellerName} &bull; Agreed Price:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatINR(activePurchase.agreedAmount)}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="gold" className="gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Booking: {activePurchase.bookingStatus}
                </Badge>
                <StatusBadge status={activePurchase.purchaseStatus} />
              </div>
            </div>

            <ProgressBar
              value={activePurchase.progressPercent}
              label={`Overall Purchase Progress (${activePurchase.progressPercent}%)`}
            />

            <div className="grid gap-3 rounded-xl bg-slate-50 p-3.5 text-xs sm:grid-cols-3 dark:bg-slate-800/60">
              <div>
                <p className="text-slate-500">Agreed Purchase Value</p>
                <p className="font-bold text-slate-900 dark:text-white">
                  {formatINR(activePurchase.agreedAmount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Milestones Paid</p>
                <p className="font-bold text-[#059669]">
                  {formatINR(activePurchase.paidAmount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Remaining Balance</p>
                <p className="font-bold text-amber-600 dark:text-amber-400">
                  {formatINR(activePurchase.remainingAmount)}
                </p>
              </div>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-[#059669]" />
                <h4 className="font-bold text-slate-900 dark:text-white">
                  Documentation Checklist
                </h4>
              </div>
              <div className="space-y-2">
                {activePurchase.documentationChecklist.map((doc) => (
                  <div
                    key={doc.key}
                    className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                      <CheckCircle2
                        className={`h-4 w-4 ${doc.completed ? 'text-[#059669]' : 'text-slate-300'}`}
                      />
                      {doc.label}
                    </span>
                    <StatusBadge status={doc.completed ? 'COMPLETED' : 'PENDING'} />
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <IndianRupee className="h-4 w-4 text-[#D4AF37]" />
                <h4 className="font-bold text-slate-900 dark:text-white">
                  Payment Milestone Timeline
                </h4>
              </div>
              <ol
                className="space-y-3 border-l-2 border-emerald-200 pl-4 dark:border-emerald-900/60"
                aria-label="Payment milestone timeline"
              >
                {activePurchase.milestones.map((ms) => (
                  <li key={ms.id} className="relative space-y-1">
                    <span
                      aria-hidden="true"
                      className={`absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-slate-900 ${
                        ms.status === 'COMPLETED'
                          ? 'bg-[#059669]'
                          : ms.status === 'IN_PROGRESS'
                          ? 'bg-amber-500'
                          : 'bg-slate-300'
                      }`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {ms.title}
                      </span>
                      <StatusBadge status={ms.status} />
                    </div>
                    <p className="text-xs font-semibold text-[#059669]">
                      {formatINR(ms.amount)}
                    </p>
                    <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock className="h-3 w-3" />
                      {ms.paidAt
                        ? `Paid on ${ms.paidAt.slice(0, 10)}`
                        : `Due by ${ms.dueDate}`}
                    </p>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
