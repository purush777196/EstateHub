import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Badge, Card } from '@/components/ui';
import { MoveHistory } from '@/features/tenant/components/MoveHistory';
import { MoveInChecklist } from '@/features/tenant/components/MoveInChecklist';
import { MoveOutRequestForm } from '@/features/tenant/components/MoveOutRequestForm';
import {
  tenantMoveService,
  type MoveHistoryPayload,
  type MoveManagementOverviewDto,
} from '@/features/tenant/services/tenantMove.service';
import { formatINR } from '@/utils';

export const TenantMoveManagement: React.FC = () => {
  const [overview, setOverview] = useState<MoveManagementOverviewDto | null>(null);
  const [history, setHistory] = useState<MoveHistoryPayload>({
    items: [],
    count: 0,
    activities: [],
  });
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [overviewRes, historyRes] = await Promise.all([
      tenantMoveService.getMoveManagement(),
      tenantMoveService.getMoveHistory(),
    ]);

    if (overviewRes.success && overviewRes.data) {
      setOverview(overviewRes.data);
    } else if (overviewRes.error) {
      toast.error(overviewRes.error);
    }

    if (historyRes.success && historyRes.data) {
      setHistory(historyRes.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const refund = overview?.refundSummary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Move-In & Move-Out Management"
        subtitle="Complete condition checklists, key handover & meter readings, request move-out inspection, and track deposit refund status."
      />

      {refund && (
        <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <ShieldCheck className="h-4 w-4 text-[#059669]" />
              <span>Security Deposit &amp; Inspection Status — {refund.propertyTitle}</span>
            </div>
            <p className="font-display text-2xl font-bold text-[#059669]">
              {formatINR(refund.securityDeposit)}
            </p>
            {refund.refundReference && (
              <p className="text-[11px] text-slate-500">
                Settlement Reference: <strong>{refund.refundReference}</strong>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={refund.refundStatus === 'REFUNDED' ? 'success' : 'warning'}>
              Refund: {refund.refundStatus.replace(/_/g, ' ')}
            </Badge>
            <Badge variant={refund.inspectionStatus === 'PASSED' ? 'success' : 'info'}>
              Inspection: {refund.inspectionStatus}
            </Badge>
          </div>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <MoveInChecklist
          leases={overview?.leases ?? []}
          existingMoveIn={overview?.moveInRecord ?? null}
          onSubmitted={() => {
            void loadAll();
          }}
        />

        <MoveOutRequestForm
          leases={overview?.leases ?? []}
          activeMoveOut={overview?.activeMoveOutRequest ?? null}
          onSubmitted={() => {
            void loadAll();
          }}
        />
      </div>

      <MoveHistory
        records={history.items}
        activities={history.activities}
        loading={loading}
      />
    </div>
  );
};
