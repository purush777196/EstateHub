import React, { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton, StatusBadge } from '@/components/ui';
import {
  purchasesService,
  type BuyerPurchaseRecord,
} from '@/features/buyer/services/purchases.service';
import { formatINR } from '@/utils';

export interface PurchaseHistoryProps {
  onSelectPurchase?: (purchaseId: string) => void;
}

export const PurchaseHistory: React.FC<PurchaseHistoryProps> = ({
  onSelectPurchase,
}) => {
  const [purchases, setPurchases] = useState<BuyerPurchaseRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    purchasesService.listPurchases().then((res) => {
      if (cancelled) return;
      if (res.success && res.data) {
        setPurchases(res.data.items);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#059669]" />
          <h3 className="font-bold text-slate-900 dark:text-white">
            Purchase History ({purchases.length})
          </h3>
        </div>
        <span className="text-xs text-slate-500">
          Verified buyer purchase agreements
        </span>
      </div>

      {loading ? (
        <Skeleton className="h-32" />
      ) : purchases.length === 0 ? (
        <EmptyState
          title="No purchase history yet"
          description="Your completed and active property purchases will appear here."
        />
      ) : (
        <div className="space-y-3">
          {purchases.map((purchase) => (
            <div
              key={purchase.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-slate-100 p-3.5 text-xs sm:flex-row sm:items-center dark:border-slate-800"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {purchase.propertyTitle}
                  </span>
                  <StatusBadge status={purchase.bookingStatus} />
                  <StatusBadge status={purchase.purchaseStatus} />
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  Agreed: <strong className="text-[#059669]">{formatINR(purchase.agreedAmount)}</strong>{' '}
                  &bull; Paid: <strong>{formatINR(purchase.paidAmount)}</strong> &bull; Date:{' '}
                  {purchase.purchasedAt.slice(0, 10)}
                </p>
              </div>
              {onSelectPurchase && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onSelectPurchase(purchase.id)}
                >
                  Inspect Milestones
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
