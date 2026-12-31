import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import {
  CAMPAIGN_AUDIENCES,
  CAMPAIGN_CHANNELS,
  CAMPAIGN_OBJECTIVES,
} from '@/features/marketing/services/campaign.service';
import {
  campaignLifecycleService,
  updateCampaignFormSchema,
} from '@/features/marketing/services/campaignLifecycle.service';
import type { MarketingCampaign } from '@/types';
import { formatINR } from '@/utils';

export interface EditCampaignModalProps {
  campaign: MarketingCampaign | null;
  onClose: () => void;
  onUpdated: (campaign: MarketingCampaign) => void;
}

export const EditCampaignModal: React.FC<EditCampaignModalProps> = ({
  campaign,
  onClose,
  onUpdated,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [objective, setObjective] = useState<MarketingCampaign['objective']>(
    'LEAD_GENERATION',
  );
  const [targetAudience, setTargetAudience] = useState<string>(
    CAMPAIGN_AUDIENCES[0],
  );
  const [targetCity, setTargetCity] = useState(SUPPORTED_CITIES[0].city);
  const [channel, setChannel] =
    useState<MarketingCampaign['channel']>('FEATURED_BANNER');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [budget, setBudget] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!campaign) return;
    setName(campaign.name);
    setDescription(campaign.description);
    setObjective(campaign.objective);
    setTargetAudience(campaign.targetAudience ?? CAMPAIGN_AUDIENCES[0]);
    setTargetCity(campaign.targetCity);
    setChannel(campaign.channel);
    setStartDate(campaign.startDate);
    setEndDate(campaign.endDate);
    setBudget(String(campaign.budget));
    setValidationError(null);
  }, [campaign]);

  const numericBudget = Number(budget);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaign) return;
    setValidationError(null);

    const parsed = updateCampaignFormSchema.safeParse({
      name,
      description,
      objective,
      targetAudience,
      targetCity,
      channel,
      startDate,
      endDate,
      budget: budget.trim() === '' ? Number.NaN : Number(budget),
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid campaign changes.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    const res = await campaignLifecycleService.updateCampaign(
      campaign.id,
      parsed.data,
    );
    setSaving(false);

    if (!res.success || !res.data) {
      const errMsg = res.error ?? 'Failed to update campaign.';
      setValidationError(errMsg);
      toast.error(errMsg);
      return;
    }

    toast.success(res.message ?? `Campaign "${res.data.name}" updated.`);
    onUpdated(res.data);
    onClose();
  };

  return (
    <Modal
      open={Boolean(campaign)}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={campaign ? `Edit Campaign — ${campaign.name}` : 'Edit Campaign'}
    >
      {campaign && (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Edit Campaign Name *</span>
            <Input
              aria-label="Edit Campaign Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Edit Campaign Description *</span>
            <Textarea
              aria-label="Edit Campaign Description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Edit Objective *</span>
              <Select
                aria-label="Edit Campaign Objective"
                value={objective}
                onChange={(e) =>
                  setObjective(
                    e.target.value as MarketingCampaign['objective'],
                  )
                }
              >
                {CAMPAIGN_OBJECTIVES.map((obj) => (
                  <option key={obj.value} value={obj.value}>
                    {obj.label}
                  </option>
                ))}
              </Select>
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Edit Target Audience *</span>
              <Select
                aria-label="Edit Target Audience"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
              >
                {CAMPAIGN_AUDIENCES.map((aud) => (
                  <option key={aud} value={aud}>
                    {aud}
                  </option>
                ))}
              </Select>
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Edit Target City *</span>
              <Select
                aria-label="Edit Target City"
                value={targetCity}
                onChange={(e) => setTargetCity(e.target.value)}
              >
                {SUPPORTED_CITIES.map((c) => (
                  <option key={c.city} value={c.city}>
                    {c.city}
                  </option>
                ))}
              </Select>
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Edit Channel *</span>
              <Select
                aria-label="Edit Campaign Channel"
                value={channel}
                onChange={(e) =>
                  setChannel(e.target.value as MarketingCampaign['channel'])
                }
              >
                {CAMPAIGN_CHANNELS.map((ch) => (
                  <option key={ch.value} value={ch.value}>
                    {ch.label}
                  </option>
                ))}
              </Select>
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Edit Start Date *</span>
              <Input
                aria-label="Edit Campaign Start Date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>

            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Edit End Date *</span>
              <Input
                aria-label="Edit Campaign End Date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Edit Budget (INR) *</span>
            <Input
              aria-label="Edit Campaign Budget"
              type="number"
              min="1"
              step="1000"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
            {Number.isFinite(numericBudget) && numericBudget > 0 && (
              <span className="block text-[11px] text-[#059669]">
                Budget: {formatINR(numericBudget)}
              </span>
            )}
          </label>

          {validationError && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              {validationError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" variant="secondary" disabled={saving}>
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
