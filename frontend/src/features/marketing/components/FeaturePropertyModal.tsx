import React, { useEffect, useState } from 'react';
import { Save, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Modal, Select } from '@/components/ui';
import {
  featuredPropertyService,
  featurePropertyFormSchema,
  getTodayUtc,
  type FeaturedPropertyEntry,
} from '@/features/marketing/services/featuredProperty.service';
import type { Property } from '@/types';
import { formatINR } from '@/utils';

function defaultEndDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 30);
  return date.toISOString().slice(0, 10);
}

export interface FeaturePropertyModalProps {
  open: boolean;
  editingEntry: FeaturedPropertyEntry | null;
  eligibleProperties: Property[];
  onClose: () => void;
  onSaved: (entry: FeaturedPropertyEntry, mode: 'create' | 'edit') => void;
}

export const FeaturePropertyModal: React.FC<FeaturePropertyModalProps> = ({
  open,
  editingEntry,
  eligibleProperties,
  onClose,
  onSaved,
}) => {
  const [propertyId, setPropertyId] = useState('');
  const [startDate, setStartDate] = useState(getTodayUtc());
  const [endDate, setEndDate] = useState(defaultEndDate());
  const [priority, setPriority] = useState('1');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingEntry) {
      setPropertyId(editingEntry.propertyId);
      setStartDate(editingEntry.startDate);
      setEndDate(editingEntry.endDate);
      setPriority(String(editingEntry.priority));
      setNote(editingEntry.note ?? '');
    } else {
      setPropertyId(eligibleProperties[0]?.id ?? '');
      setStartDate(getTodayUtc());
      setEndDate(defaultEndDate());
      setPriority('1');
      setNote('');
    }
  }, [open, editingEntry, eligibleProperties]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = featurePropertyFormSchema.safeParse({
      propertyId,
      startDate,
      endDate,
      priority: Number(priority),
      note: note.trim() || undefined,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid featured property settings';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    if (editingEntry) {
      const res = await featuredPropertyService.updateFeaturedProperty(editingEntry.id, {
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        priority: parsed.data.priority,
        note: parsed.data.note,
      });
      setSaving(false);

      if (!res.success || !res.data) {
        const errMsg = res.error ?? res.message ?? 'Unable to update featured schedule';
        setFormError(errMsg);
        toast.error(errMsg);
        return;
      }

      toast.success('Featured property schedule updated.');
      onSaved(res.data, 'edit');
      onClose();
      return;
    }

    const res = await featuredPropertyService.addFeaturedProperty(parsed.data);
    setSaving(false);

    if (!res.success || !res.data) {
      const errMsg = res.error ?? res.message ?? 'Unable to add featured property';
      setFormError(errMsg);
      toast.error(errMsg);
      return;
    }

    toast.success(`Featured ${res.data.title} on the homepage showcase.`);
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
        editingEntry
          ? `Edit Featured Schedule — ${editingEntry.title}`
          : 'Add Featured Property'
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {!editingEntry ? (
          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Eligible Published Property *</span>
            <Select
              aria-label="Eligible Property"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
            >
              {eligibleProperties.length === 0 ? (
                <option value="">No eligible published properties available</option>
              ) : (
                eligibleProperties.map((prop) => (
                  <option key={prop.id} value={prop.id}>
                    {prop.title} — {prop.city} ({formatINR(prop.price)})
                  </option>
                ))
              )}
            </Select>
          </label>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">
              {editingEntry.title}
            </span>{' '}
            ({editingEntry.city} • {formatINR(editingEntry.price)})
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Start Date *</span>
            <Input
              aria-label="Featured Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Expiry Date *</span>
            <Input
              aria-label="Featured Expiry Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Display Priority (1 = Highest) *</span>
            <Input
              aria-label="Display Priority"
              type="number"
              min="1"
              max="100"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Placement Note (Optional)</span>
            <Input
              aria-label="Featured Placement Note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Festive Homepage Hero"
            />
          </label>
        </div>

        {formError && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
            {formError}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={saving || (!editingEntry && eligibleProperties.length === 0)}
          >
            {editingEntry ? (
              <>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Schedule'}
              </>
            ) : (
              <>
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                {saving ? 'Featuring...' : 'Add to Featured'}
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
