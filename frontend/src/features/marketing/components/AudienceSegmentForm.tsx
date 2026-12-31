import React, { useEffect, useState } from 'react';
import { Save, ShieldCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import {
  AUDIENCE_INTEREST_OPTIONS,
  audienceSegmentFormSchema,
  audienceService,
  SEGMENT_PROPERTY_TYPES,
  type AudienceInterestCategory,
  type AudienceSegment,
  type SegmentPropertyType,
} from '@/features/marketing/services/audience.service';

export interface AudienceSegmentFormProps {
  open: boolean;
  editingSegment: AudienceSegment | null;
  onClose: () => void;
  onSaved: (segment: AudienceSegment, mode: 'create' | 'edit') => void;
}

export const AudienceSegmentForm: React.FC<AudienceSegmentFormProps> = ({
  open,
  editingSegment,
  onClose,
  onSaved,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [preferredLocations, setPreferredLocations] = useState<string[]>([]);
  const [preferredPropertyTypes, setPreferredPropertyTypes] = useState<
    SegmentPropertyType[]
  >([]);
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [interestCategory, setInterestCategory] =
    useState<AudienceInterestCategory>('BUYER');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingSegment) {
      setName(editingSegment.name);
      setDescription(editingSegment.description);
      setPreferredLocations(editingSegment.preferredLocations);
      setPreferredPropertyTypes(editingSegment.preferredPropertyTypes);
      setBudgetMin(
        editingSegment.budgetMin !== null ? String(editingSegment.budgetMin) : '',
      );
      setBudgetMax(
        editingSegment.budgetMax !== null ? String(editingSegment.budgetMax) : '',
      );
      setInterestCategory(editingSegment.interestCategory);
    } else {
      setName('');
      setDescription('');
      setPreferredLocations(['Hyderabad']);
      setPreferredPropertyTypes(['APARTMENT']);
      setBudgetMin('');
      setBudgetMax('');
      setInterestCategory('BUYER');
    }
  }, [open, editingSegment]);

  const toggleLocation = (city: string) => {
    setPreferredLocations((prev) =>
      prev.includes(city) ? prev.filter((item) => item !== city) : [...prev, city],
    );
  };

  const togglePropertyType = (type: SegmentPropertyType) => {
    setPreferredPropertyTypes((prev) =>
      prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = audienceSegmentFormSchema.safeParse({
      name,
      description,
      preferredLocations,
      preferredPropertyTypes,
      budgetMin: budgetMin.trim() ? Number(budgetMin) : undefined,
      budgetMax: budgetMax.trim() ? Number(budgetMax) : undefined,
      interestCategory,
    });

    if (!parsed.success) {
      const errMsg = parsed.error.issues[0]?.message ?? 'Invalid audience segment criteria';
      setFormError(errMsg);
      toast.error(errMsg);
      return;
    }

    setSaving(true);
    if (editingSegment) {
      const res = await audienceService.updateAudienceSegment(
        editingSegment.id,
        parsed.data,
      );
      setSaving(false);
      if (!res.success || !res.data) {
        const errMsg = res.error ?? res.message ?? 'Unable to update audience segment';
        setFormError(errMsg);
        toast.error(errMsg);
        return;
      }
      toast.success(`Updated audience segment "${res.data.name}".`);
      onSaved(res.data, 'edit');
      onClose();
      return;
    }

    const res = await audienceService.createAudienceSegment(parsed.data);
    setSaving(false);
    if (!res.success || !res.data) {
      const errMsg = res.error ?? res.message ?? 'Unable to create audience segment';
      setFormError(errMsg);
      toast.error(errMsg);
      return;
    }

    toast.success(`Created audience segment "${res.data.name}".`);
    onSaved(res.data, 'create');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={
        editingSegment
          ? `Edit Segment — ${editingSegment.name}`
          : 'Create Audience Segment'
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Segment Name *</span>
          <Input
            aria-label="Segment Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., West Hyderabad Villa Seekers"
          />
        </label>

        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Segment Description *</span>
          <Textarea
            aria-label="Segment Description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe location, property category, and budget intent..."
          />
        </label>

        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Buyer / Tenant Interest Category *</span>
          <Select
            aria-label="Interest Category"
            value={interestCategory}
            onChange={(e) =>
              setInterestCategory(e.target.value as AudienceInterestCategory)
            }
          >
            {AUDIENCE_INTEREST_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </label>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Preferred Locations
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SUPPORTED_CITIES.map((cityObj) => {
              const checked = preferredLocations.includes(cityObj.city);
              return (
                <label
                  key={cityObj.city}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition ${
                    checked
                      ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleLocation(cityObj.city)}
                    aria-label={`Location ${cityObj.city}`}
                    className="h-3 w-3"
                  />
                  {cityObj.city}
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Property Type Preferences
          </span>
          <div className="flex flex-wrap gap-1.5">
            {SEGMENT_PROPERTY_TYPES.map((pt) => {
              const checked = preferredPropertyTypes.includes(pt.value);
              return (
                <label
                  key={pt.value}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition ${
                    checked
                      ? 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePropertyType(pt.value)}
                    aria-label={`Property type ${pt.label}`}
                    className="h-3 w-3"
                  />
                  {pt.label}
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Minimum Budget (INR)</span>
            <Input
              aria-label="Minimum Budget"
              type="number"
              min="0"
              value={budgetMin}
              onChange={(e) => setBudgetMin(e.target.value)}
              placeholder="Optional"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Maximum Budget (INR)</span>
            <Input
              aria-label="Maximum Budget"
              type="number"
              min="1"
              value={budgetMax}
              onChange={(e) => setBudgetMax(e.target.value)}
              placeholder="Optional"
            />
          </label>
        </div>

        <p className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          Segmentation uses consented non-sensitive preferences and aggregates counts only.
        </p>

        {formError && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
            {formError}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {editingSegment ? (
              <>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Segment'}
              </>
            ) : (
              <>
                <Users className="mr-1.5 h-3.5 w-3.5" />
                {saving ? 'Creating...' : 'Create Segment'}
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
