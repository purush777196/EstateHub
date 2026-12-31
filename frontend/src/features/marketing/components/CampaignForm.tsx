import React, { useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Select, Textarea } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import {
  CAMPAIGN_AUDIENCES,
  CAMPAIGN_CHANNELS,
  CAMPAIGN_OBJECTIVES,
  campaignService,
  createCampaignFormSchema,
} from '@/features/marketing/services/campaign.service';
import type { MarketingCampaign } from '@/types';
import { formatINR } from '@/utils';

export interface CampaignFormProps {
  onCreated: (campaign: MarketingCampaign) => void;
  onCancel?: () => void;
}

function getDefaultDates() {
  const start = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 32 * 86_400_000).toISOString().slice(0, 10);
  return { start, end };
}

export const CampaignForm: React.FC<CampaignFormProps> = ({
  onCreated,
  onCancel,
}) => {
  const defaults = useMemo(getDefaultDates, []);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [objective, setObjective] = useState<
    'LEAD_GENERATION' | 'BRAND_AWARENESS' | 'LUXURY_SHOWCASE' | 'PROJECT_LAUNCH' | 'CONVERSION'
  >('LEAD_GENERATION');
  const [targetAudience, setTargetAudience] = useState<string>(
    CAMPAIGN_AUDIENCES[0],
  );
  const [targetCity, setTargetCity] = useState(SUPPORTED_CITIES[0].city);
  const [channel, setChannel] = useState<
    'SEARCH' | 'SOCIAL' | 'EMAIL' | 'FEATURED_BANNER'
  >('FEATURED_BANNER');
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);
  const [budget, setBudget] = useState('250000');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const numericBudget = Number(budget);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const parsed = createCampaignFormSchema.safeParse({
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
      const msg = parsed.error.issues[0]?.message ?? 'Please check campaign inputs.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    const res = await campaignService.createCampaign(parsed.data);
    setSubmitting(false);

    if (!res.success || !res.data) {
      const msg = res.error ?? 'Failed to save campaign draft.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    toast.success(res.message ?? `Campaign "${res.data.name}" saved as Draft.`);
    onCreated(res.data);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Campaign Name *</span>
        <Input
          aria-label="Campaign Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Festive Hyderabad Villa Showcase"
        />
      </label>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Campaign Description *</span>
        <Textarea
          aria-label="Campaign Description"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe key campaign messaging, promoted inventory, and KPIs..."
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Campaign Objective *</span>
          <Select
            aria-label="Campaign Objective"
            value={objective}
            onChange={(e) =>
              setObjective(
                e.target.value as
                  | 'LEAD_GENERATION'
                  | 'BRAND_AWARENESS'
                  | 'LUXURY_SHOWCASE'
                  | 'PROJECT_LAUNCH'
                  | 'CONVERSION',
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
          <span>Target Audience *</span>
          <Select
            aria-label="Target Audience"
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
          <span>Target City *</span>
          <Select
            aria-label="Target City"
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
          <span>Channel *</span>
          <Select
            aria-label="Campaign Channel"
            value={channel}
            onChange={(e) =>
              setChannel(
                e.target.value as
                  | 'SEARCH'
                  | 'SOCIAL'
                  | 'EMAIL'
                  | 'FEATURED_BANNER',
              )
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
          <span>Start Date *</span>
          <Input
            aria-label="Campaign Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>End Date *</span>
          <Input
            aria-label="Campaign End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
      </div>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Campaign Budget (INR) *</span>
        <Input
          aria-label="Campaign Budget (INR)"
          type="number"
          min="1"
          step="1000"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
        />
        {Number.isFinite(numericBudget) && numericBudget > 0 && (
          <span className="block text-[11px] text-[#059669]">
            Budget preview: {formatINR(numericBudget)}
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

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" variant="secondary" disabled={submitting}>
          <Save className="h-3.5 w-3.5" />
          {submitting ? 'Saving Draft...' : 'Save as Draft'}
        </Button>
      </div>
    </form>
  );
};
