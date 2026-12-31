import React from 'react';
import { AlertTriangle, IndianRupee, Pencil } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import {
  calculateBudgetMetrics,
  computeTotalBudgetSummary,
} from '@/features/marketing/utils/budgetUtils';
import type { MarketingCampaign } from '@/types';
import { formatINR } from '@/utils';

export interface CampaignBudgetCardProps {
  campaigns: MarketingCampaign[];
  featuredCampaign?: MarketingCampaign | null;
  onEditBudget?: (campaign: MarketingCampaign) => void;
}

export const CampaignBudgetCard: React.FC<CampaignBudgetCardProps> = ({
  campaigns,
  featuredCampaign,
  onEditBudget,
}) => {
  const summary = computeTotalBudgetSummary(campaigns);
  const focus = featuredCampaign ?? campaigns[0] ?? null;
  const focusMetrics = focus
    ? calculateBudgetMetrics(focus.budget, focus.spent)
    : null;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IndianRupee className="h-5 w-5 text-[#059669]" />
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Campaign Budget Allocation &amp; Utilization
            </h3>
            <p className="text-xs text-slate-500">
              Monitor INR spend across {campaigns.length} campaigns; alerts trigger at 80% utilization.
            </p>
          </div>
        </div>

        {summary.warningCampaignCount > 0 && (
          <Badge variant="warning">
            <AlertTriangle className="h-3.5 w-3.5" />
            {summary.warningCampaignCount} campaign
            {summary.warningCampaignCount === 1 ? '' : 's'} at &ge;80% spend
          </Badge>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <p className="text-xs text-slate-500">Total Allocated Budget</p>
          <p
            className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white"
            data-testid="total-allocated-budget"
          >
            {formatINR(summary.totalAllocated)}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <p className="text-xs text-slate-500">Total Spent</p>
          <p
            className="mt-1 font-display text-lg font-bold text-amber-600 dark:text-amber-400"
            data-testid="total-spent-budget"
          >
            {formatINR(summary.totalSpent)}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <p className="text-xs text-slate-500">Remaining Budget</p>
          <p
            className="mt-1 font-display text-lg font-bold text-[#059669]"
            data-testid="total-remaining-budget"
          >
            {formatINR(summary.totalRemaining)}
          </p>
        </div>
      </div>

      {focus && focusMetrics && (
        <div className="space-y-2 rounded-xl border border-slate-100 p-3.5 text-xs dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {`Highlighted: ${focus.name} (${focusMetrics.utilizationPercent}% used)`}
            </span>

            {onEditBudget &&
              focus.status !== 'COMPLETED' &&
              focus.status !== 'ARCHIVED' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onEditBudget(focus)}
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit Budget
                </Button>
              )}
          </div>

          <div
            role="progressbar"
            aria-label="Campaign budget utilization"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(focusMetrics.clampedPercent)}
            className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
          >
            <div
              className={`h-full transition-all ${
                focusMetrics.isNearLimit ? 'bg-amber-500' : 'bg-[#059669]'
              }`}
              style={{ width: `${focusMetrics.clampedPercent}%` }}
            />
          </div>

          <div className="flex flex-wrap justify-between text-[11px] text-slate-500">
            <span>Spent: {formatINR(focusMetrics.spent)}</span>
            <span>Remaining: {formatINR(focusMetrics.remainingBudget)}</span>
          </div>

          {focusMetrics.isNearLimit && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Warning: Spending has reached {focusMetrics.utilizationPercent}% of allocated budget (80%+ threshold).
              </span>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
