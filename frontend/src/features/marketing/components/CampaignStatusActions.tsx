import React, { useState } from 'react';
import { CheckCheck, Pause, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Modal } from '@/components/ui';
import {
  campaignLifecycleService,
  type CampaignLifecycleStatus,
} from '@/features/marketing/services/campaignLifecycle.service';
import type { MarketingCampaign } from '@/types';

interface PendingTransition {
  nextStatus: CampaignLifecycleStatus;
  title: string;
  description: string;
  confirmLabel: string;
}

export interface CampaignStatusActionsProps {
  campaign: MarketingCampaign;
  onStatusUpdated: (updated: MarketingCampaign) => void;
}

export const CampaignStatusActions: React.FC<CampaignStatusActionsProps> = ({
  campaign,
  onStatusUpdated,
}) => {
  const [pendingAction, setPendingAction] = useState<PendingTransition | null>(
    null,
  );
  const [updating, setUpdating] = useState(false);

  const handleConfirmTransition = async () => {
    if (!pendingAction) return;
    setUpdating(true);
    const res = await campaignLifecycleService.transitionStatus(
      campaign.id,
      pendingAction.nextStatus,
    );
    setUpdating(false);

    if (!res.success || !res.data) {
      toast.error(res.error ?? 'Failed to update campaign status.');
      return;
    }

    toast.success(
      res.message ?? `Campaign status updated to ${res.data.status}.`,
    );
    onStatusUpdated(res.data);
    setPendingAction(null);
  };

  if (campaign.status === 'COMPLETED' || campaign.status === 'ARCHIVED') {
    return null;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {campaign.status === 'DRAFT' && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              setPendingAction({
                nextStatus: 'ACTIVE',
                title: 'Confirm Campaign Activation',
                description: `Activate "${campaign.name}" so it runs from ${campaign.startDate} to ${campaign.endDate}?`,
                confirmLabel: 'Confirm Activate',
              })
            }
          >
            <Play className="h-3.5 w-3.5" /> Activate
          </Button>
        )}

        {campaign.status === 'ACTIVE' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setPendingAction({
                nextStatus: 'PAUSED',
                title: 'Confirm Pause Campaign',
                description: `Pause "${campaign.name}"? You can resume it at any time.`,
                confirmLabel: 'Confirm Pause',
              })
            }
          >
            <Pause className="h-3.5 w-3.5" /> Pause
          </Button>
        )}

        {campaign.status === 'PAUSED' && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              setPendingAction({
                nextStatus: 'ACTIVE',
                title: 'Confirm Resume Campaign',
                description: `Resume "${campaign.name}" and mark it Active?`,
                confirmLabel: 'Confirm Resume',
              })
            }
          >
            <Play className="h-3.5 w-3.5" /> Resume
          </Button>
        )}

        {(campaign.status === 'ACTIVE' || campaign.status === 'PAUSED') && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setPendingAction({
                nextStatus: 'COMPLETED',
                title: 'Confirm Mark Completed',
                description: `Mark "${campaign.name}" as Completed? Completed campaigns cannot be re-activated or edited.`,
                confirmLabel: 'Confirm Complete',
              })
            }
          >
            <CheckCheck className="h-3.5 w-3.5" /> Complete
          </Button>
        )}
      </div>

      <Modal
        open={Boolean(pendingAction)}
        onClose={() => {
          if (!updating) setPendingAction(null);
        }}
        title={pendingAction?.title ?? 'Confirm Status Change'}
      >
        {pendingAction && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 dark:text-slate-300">
              {pendingAction.description}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={updating}
                onClick={() => setPendingAction(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={updating}
                onClick={() => void handleConfirmTransition()}
              >
                {updating ? 'Updating...' : pendingAction.confirmLabel}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};
