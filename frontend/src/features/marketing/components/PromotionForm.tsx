import React, { useEffect, useMemo, useState } from 'react';
import { Save, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { DiscountPreview } from '@/features/marketing/components/DiscountPreview';
import {
  getTodayUtc,
  promotionFormSchema,
  promotionService,
  type DiscountType,
  type EligibilityScope,
  type PromotionalOffer,
} from '@/features/marketing/services/promotion.service';
import type { Property } from '@/types';
import { formatINR } from '@/utils';

function defaultEndDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 30);
  return date.toISOString().slice(0, 10);
}

export interface PromotionFormProps {
  open: boolean;
  editingOffer: PromotionalOffer | null;
  eligibleProperties: Property[];
  onClose: () => void;
  onSaved: (offer: PromotionalOffer, mode: 'create' | 'edit') => void;
}

export const PromotionForm: React.FC<PromotionFormProps> = ({
  open,
  editingOffer,
  eligibleProperties,
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('10');
  const [eligibilityScope, setEligibilityScope] =
    useState<EligibilityScope>('ALL_PUBLISHED');
  const [eligiblePropertyIds, setEligiblePropertyIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(getTodayUtc());
  const [endDate, setEndDate] = useState(defaultEndDate());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingOffer) {
      setTitle(editingOffer.title);
      setDescription(editingOffer.description);
      setPromoCode(editingOffer.promoCode);
      setDiscountType(editingOffer.discountType);
      setDiscountValue(String(editingOffer.discountValue));
      setEligibilityScope(editingOffer.eligibilityScope);
      setEligiblePropertyIds(editingOffer.eligiblePropertyIds);
      setStartDate(editingOffer.startDate);
      setEndDate(editingOffer.endDate);
    } else {
      setTitle('');
      setDescription('');
      setPromoCode('');
      setDiscountType('PERCENTAGE');
      setDiscountValue('10');
      setEligibilityScope('ALL_PUBLISHED');
      setEligiblePropertyIds([]);
      setStartDate(getTodayUtc());
      setEndDate(defaultEndDate());
    }
  }, [open, editingOffer]);

  const previewBaseAmount = useMemo(() => {
    const pool =
      eligibilityScope === 'SPECIFIC_PROPERTIES' && eligiblePropertyIds.length > 0
        ? eligibleProperties.filter((p) => eligiblePropertyIds.includes(p.id))
        : eligibleProperties;
    if (pool.length === 0) return 5000000;
    return Math.min(...pool.map((p) => p.price));
  }, [eligibilityScope, eligiblePropertyIds, eligibleProperties]);

  const togglePropertySelection = (id: string) => {
    setEligiblePropertyIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = promotionFormSchema.safeParse({
      title,
      description,
      promoCode,
      discountType,
      discountValue: Number(discountValue),
      eligibilityScope,
      eligiblePropertyIds,
      startDate,
      endDate,
    });

    if (!parsed.success) {
      const errMsg = parsed.error.issues[0]?.message ?? 'Invalid promotional offer details';
      setFormError(errMsg);
      toast.error(errMsg);
      return;
    }

    setSaving(true);
    if (editingOffer) {
      const res = await promotionService.updatePromotion(editingOffer.id, parsed.data);
      setSaving(false);
      if (!res.success || !res.data) {
        const errMsg = res.error ?? res.message ?? 'Unable to update promotional offer';
        setFormError(errMsg);
        toast.error(errMsg);
        return;
      }
      toast.success(`Updated promotion "${res.data.title}".`);
      onSaved(res.data, 'edit');
      onClose();
      return;
    }

    const res = await promotionService.createPromotion(parsed.data);
    setSaving(false);
    if (!res.success || !res.data) {
      const errMsg = res.error ?? res.message ?? 'Unable to create promotional offer';
      setFormError(errMsg);
      toast.error(errMsg);
      return;
    }

    toast.success(`Created promotion "${res.data.title}" (${res.data.promoCode}).`);
    onSaved(res.data, 'create');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={editingOffer ? `Edit Promotion — ${editingOffer.title}` : 'Create Promotional Offer'}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Promotion Title *</span>
            <Input
              aria-label="Promotion Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Festive Registration Waiver"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Promo Code (Optional)</span>
            <Input
              aria-label="Promo Code"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="Auto-generated if blank"
            />
          </label>
        </div>

        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Promotion Description *</span>
          <Textarea
            aria-label="Promotion Description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe offer benefits, validity terms, and applicable buyers..."
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Discount Type *</span>
            <Select
              aria-label="Discount Type"
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as DiscountType)}
            >
              <option value="PERCENTAGE">Percentage Discount (%)</option>
              <option value="FIXED_AMOUNT">Fixed Amount Discount (INR)</option>
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>
              {discountType === 'PERCENTAGE' ? 'Discount Percentage (%) *' : 'Discount Amount (INR) *'}
            </span>
            <Input
              aria-label="Discount Value"
              type="number"
              min="1"
              step={discountType === 'PERCENTAGE' ? '0.5' : '1000'}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
            />
          </label>
        </div>

        <div className="space-y-2">
          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Property Eligibility *</span>
            <Select
              aria-label="Property Eligibility Scope"
              value={eligibilityScope}
              onChange={(e) => setEligibilityScope(e.target.value as EligibilityScope)}
            >
              <option value="ALL_PUBLISHED">All Published Properties</option>
              <option value="SPECIFIC_PROPERTIES">Selected Published Properties</option>
            </Select>
          </label>

          {eligibilityScope === 'SPECIFIC_PROPERTIES' && (
            <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
              {eligibleProperties.length === 0 ? (
                <p className="text-xs text-slate-500">No published properties available.</p>
              ) : (
                eligibleProperties.map((prop) => {
                  const checked = eligiblePropertyIds.includes(prop.id);
                  return (
                    <label
                      key={prop.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePropertySelection(prop.id)}
                          aria-label={`Eligible property ${prop.title}`}
                        />
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {prop.title}
                        </span>
                        <span className="text-slate-500">({prop.city})</span>
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {formatINR(prop.price)}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Start Date *</span>
            <Input
              aria-label="Promotion Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Expiry Date *</span>
            <Input
              aria-label="Promotion Expiry Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
        </div>

        <DiscountPreview
          baseAmount={previewBaseAmount}
          discountType={discountType}
          discountValue={Number(discountValue) || 0}
          label="Live INR Discount Preview (Lowest Eligible Property)"
        />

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
            {editingOffer ? (
              <>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Promotion'}
              </>
            ) : (
              <>
                <Tag className="mr-1.5 h-3.5 w-3.5" />
                {saving ? 'Creating...' : 'Create Promotion'}
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
