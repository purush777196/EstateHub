import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Modal, Textarea } from '@/components/ui';
import {
  campaignBudgetService,
  type CampaignBudgetDto,
} from '@/features/marketing/services/campaignBudget.service';
import {
  calculateBudgetMetrics,
  updateBudgetFormSchema,
} from '@/features/marketing/utils/budgetUtils';
import type { MarketingCampaign } from '@/types';
import { formatINR } from '@/utils';

export interface BudgetEditModalProps {
  campaign: MarketingCampaign | null;
  onClose: () => void;
  onBudgetUpdated: (updatedCampaign: MarketingCampaign, budgetDto: CampaignBudgetDto) => void;
}

export const BudgetEditModal: React.FC<BudgetEditModalProps> = ({
  campaign,
  onClose,
  onBudgetUpdated,
}) => {
  const [budget, setBudget] = useState('');
  const [reason, setReason] = useState('');
  const [budgetDetails, setBudgetDetails] = useState<CampaignBudgetDto | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!campaign) {
      setBudgetDetails(null);
      return;
    }

    setBudget(String(campaign.budget));
    setReason('');
    setValidationError(null);
    setLoadingDetails(true);

    let cancelled = false;
    void campaignBudgetService.getCampaignBudget(campaign.id).then((res) => {
      if (cancelled) return;
      if (res.success && res.data) {
        setBudgetDetails(res.data);
        setBudget(String(res.data.allocatedBudget));
      } else if (res.error) {
        toast.error(res.error);
      }
      setLoadingDetails(false);
    });

    return () => {
      cancelled = true;
    };
  }, [campaign]);

  const parsedBudgetNum = Number(budget);
  const liveSpent = budgetDetails?.spent ?? campaign?.spent ?? 0;
  const previewMetrics = calculateBudgetMetrics(
    Number.isFinite(parsedBudgetNum) && parsedBudgetNum > 0
      ? parsedBudgetNum
      : campaign?.budget ?? 0,
    liveSpent,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaign) return;
    setValidationError(null);

    const parsed = updateBudgetFormSchema.safeParse({
      budget: budget.trim() === '' ? Number.NaN : Number(budget),
      reason,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid campaign budget.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    if (parsed.data.budget < liveSpent) {
      const msg = `Budget cannot be lower than existing campaign expenditure (${formatINR(liveSpent)}).`;
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    const res = await campaignBudgetService.updateCampaignBudget(
      campaign.id,
      parsed.data,
    );
    setSaving(false);

    if (!res.success || !res.data) {
      const errMsg = res.error ?? 'Failed to update campaign budget.';
      setValidationError(errMsg);
      toast.error(errMsg);
      return;
    }

    setBudgetDetails(res.data);
    toast.success(
      `Budget updated to ${formatINR(res.data.allocatedBudget)} for "${campaign.name}".`,
    );
    onBudgetUpdated(
      { ...campaign, budget: res.data.allocatedBudget },
      res.data,
    );
    onClose();
  };

  return (
    <Modal
      open={Boolean(campaign)}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={campaign ? `Manage Budget — ${campaign.name}` : 'Manage Budget'}
    >
      {campaign && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
            <div>
              <p className="text-slate-500">Allocated</p>
              <p className="font-bold text-slate-900 dark:text-white">
                {formatINR(previewMetrics.allocatedBudget)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Spent</p>
              <p className="font-bold text-amber-600 dark:text-amber-400">
                {formatINR(previewMetrics.spent)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Remaining</p>
              <p className="font-bold text-[#059669]">
                {formatINR(previewMetrics.remainingBudget)}
              </p>
            </div>
          </div>

          {previewMetrics.isNearLimit && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Utilization is {previewMetrics.utilizationPercent}% (&ge;80% threshold). Consider increasing allocation.
              </span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
            <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Allocated Budget (INR) *</span>
              <Input
                aria-label="Allocated Budget (INR)"
                type="number"
                min="1"
                step="1000"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </label>

            <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Adjustment Reason (Optional)</span>
              <Textarea
                aria-label="Budget Adjustment Reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Added weekend search ad allocation..."
              />
            </label>

            {validationError && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
              >
                {validationError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={saving}
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Updating...' : 'Save Budget'}
              </Button>
            </div>
          </form>

          <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Budget Adjustment History
            </h4>
            {loadingDetails ? (
              <p className="text-xs text-slate-500">Loading adjustment history...</p>
            ) : !budgetDetails || budgetDetails.adjustmentHistory.length === 0 ? (
              <p className="text-xs text-slate-500">
                No budget adjustments recorded yet.
              </p>
            ) : (
              <ul
                aria-label="Budget adjustment history"
                className="max-h-40 space-y-2 overflow-y-auto text-xs"
              >
                {budgetDetails.adjustmentHistory.map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {entry.previousBudget > 0
                          ? `${formatINR(entry.previousBudget)} -> ${formatINR(entry.newBudget)}`
                          : `Initial: ${formatINR(entry.newBudget)}`}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Clock className="h-3 w-3" />
                        {entry.adjustedAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {entry.reason} • By {entry.adjustedBy}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
