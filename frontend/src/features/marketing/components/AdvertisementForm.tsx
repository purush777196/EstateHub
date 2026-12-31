import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Megaphone, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { BannerPreview } from '@/features/marketing/components/BannerPreview';
import {
  advertisementFormSchema,
  advertisementService,
  BANNER_PLACEMENTS,
  getTodayUtc,
  validateBannerImageFile,
  type AdvertisementItem,
  type BannerPlacement,
} from '@/features/marketing/services/advertisement.service';
import type { Property } from '@/types';
import { formatINR } from '@/utils';

function defaultEndDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 30);
  return date.toISOString().slice(0, 10);
}

export interface AdvertisementFormProps {
  open: boolean;
  editingAd: AdvertisementItem | null;
  eligibleProperties: Property[];
  onClose: () => void;
  onSaved: (item: AdvertisementItem, mode: 'create' | 'edit') => void;
}

export const AdvertisementForm: React.FC<AdvertisementFormProps> = ({
  open,
  editingAd,
  eligibleProperties,
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [propertyId, setPropertyId] = useState('');
  const [placement, setPlacement] = useState<BannerPlacement>('HOME_HERO');
  const [startDate, setStartDate] = useState(getTodayUtc());
  const [endDate, setEndDate] = useState(defaultEndDate());
  const [bannerImageBase64, setBannerImageBase64] = useState<string | undefined>();
  const [bannerFileName, setBannerFileName] = useState<string | undefined>();
  const [approvedMediaUrl, setApprovedMediaUrl] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingAd) {
      setTitle(editingAd.title);
      setDescription(editingAd.description);
      setPropertyId(editingAd.propertyId);
      setPlacement(editingAd.placement);
      setStartDate(editingAd.startDate);
      setEndDate(editingAd.endDate);
      if (editingAd.bannerImageUrl.startsWith('data:image/')) {
        setBannerImageBase64(editingAd.bannerImageUrl);
        setApprovedMediaUrl(undefined);
      } else {
        setBannerImageBase64(undefined);
        setApprovedMediaUrl(editingAd.bannerImageUrl);
      }
      setBannerFileName(editingAd.bannerFileName);
    } else {
      const firstProp = eligibleProperties[0];
      setTitle('');
      setDescription('');
      setPropertyId(firstProp?.id ?? '');
      setPlacement('HOME_HERO');
      setStartDate(getTodayUtc());
      setEndDate(defaultEndDate());
      setBannerImageBase64(undefined);
      setBannerFileName(undefined);
      setApprovedMediaUrl(firstProp?.images[0] || undefined);
    }
  }, [open, editingAd, eligibleProperties]);

  const selectedProperty = useMemo(
    () => eligibleProperties.find((p) => p.id === propertyId),
    [eligibleProperties, propertyId],
  );

  const handlePropertyChange = (nextId: string) => {
    setPropertyId(nextId);
    const prop = eligibleProperties.find((p) => p.id === nextId);
    if (!bannerImageBase64 && prop?.images[0]) {
      setApprovedMediaUrl(prop.images[0]);
      setBannerFileName('approved-property-media.webp');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateBannerImageFile(file);
    if (validationError) {
      setFormError(validationError);
      toast.error(validationError);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBannerImageBase64(reader.result);
        setBannerFileName(file.name);
        setApprovedMediaUrl(undefined);
        setFormError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUseApprovedMedia = () => {
    const approvedImg = selectedProperty?.images[0];
    if (!approvedImg) {
      toast.error('Selected property has no approved gallery image.');
      return;
    }
    setBannerImageBase64(undefined);
    setApprovedMediaUrl(approvedImg);
    setBannerFileName('approved-property-media.webp');
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = advertisementFormSchema.safeParse({
      title,
      description,
      propertyId,
      placement,
      startDate,
      endDate,
      bannerImageBase64,
      bannerFileName,
      approvedMediaUrl,
    });

    if (!parsed.success) {
      const errMsg = parsed.error.issues[0]?.message ?? 'Invalid advertisement inputs';
      setFormError(errMsg);
      toast.error(errMsg);
      return;
    }

    setSaving(true);
    if (editingAd) {
      const res = await advertisementService.updateAdvertisement(editingAd.id, {
        title: parsed.data.title,
        description: parsed.data.description,
        propertyId: parsed.data.propertyId,
        placement: parsed.data.placement,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        bannerImageBase64: parsed.data.bannerImageBase64,
        bannerFileName: parsed.data.bannerFileName,
        approvedMediaUrl: parsed.data.approvedMediaUrl,
      });
      setSaving(false);
      if (!res.success || !res.data) {
        const errMsg = res.error ?? res.message ?? 'Unable to update advertisement';
        setFormError(errMsg);
        toast.error(errMsg);
        return;
      }
      toast.success(`Updated advertisement "${res.data.title}".`);
      onSaved(res.data, 'edit');
      onClose();
      return;
    }

    const res = await advertisementService.createAdvertisement(parsed.data);
    setSaving(false);
    if (!res.success || !res.data) {
      const errMsg = res.error ?? res.message ?? 'Unable to create advertisement';
      setFormError(errMsg);
      toast.error(errMsg);
      return;
    }

    toast.success(`Created advertisement "${res.data.title}".`);
    onSaved(res.data, 'create');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={editingAd ? `Edit Advertisement — ${editingAd.title}` : 'Create Advertisement Banner'}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Advertisement Title *</span>
          <Input
            aria-label="Advertisement Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Festive Zero-Brokerage Villa Showcase"
          />
        </label>

        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Advertisement Description *</span>
          <Textarea
            aria-label="Advertisement Description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Highlight key amenities, offer dates, and call to action..."
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Target Property (Published) *</span>
            <Select
              aria-label="Target Property"
              value={propertyId}
              onChange={(e) => handlePropertyChange(e.target.value)}
            >
              {eligibleProperties.length === 0 ? (
                <option value="">No eligible published properties</option>
              ) : (
                eligibleProperties.map((prop) => (
                  <option key={prop.id} value={prop.id}>
                    {prop.title} — {prop.city} ({formatINR(prop.price)})
                  </option>
                ))
              )}
            </Select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Banner Placement *</span>
            <Select
              aria-label="Banner Placement"
              value={placement}
              onChange={(e) => setPlacement(e.target.value as BannerPlacement)}
            >
              {BANNER_PLACEMENTS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Start Date *</span>
            <Input
              aria-label="Advertisement Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Expiry Date *</span>
            <Input
              aria-label="Advertisement Expiry Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </label>
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <ImagePlus className="h-3.5 w-3.5 text-emerald-600" />
              Banner Image (JPG, PNG, WebP • Max 5 MB)
            </span>
            {selectedProperty?.images[0] && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleUseApprovedMedia}
              >
                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                Use Approved Property Image
              </Button>
            )}
          </div>
          <input
            aria-label="Banner Image Upload"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-800 hover:file:bg-slate-200 dark:text-slate-300 dark:file:bg-slate-800 dark:file:text-slate-200"
          />
          {bannerFileName && (
            <p className="text-[11px] text-slate-500">
              Selected media: <span className="font-medium">{bannerFileName}</span>
            </p>
          )}
        </div>

        <BannerPreview
          title={title}
          description={description}
          placement={placement}
          imageUrl={bannerImageBase64 ?? approvedMediaUrl}
          propertyTitle={selectedProperty?.title}
          propertyCity={selectedProperty?.city}
          propertyPrice={selectedProperty?.price}
          startDate={startDate}
          endDate={endDate}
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
          <Button type="submit" disabled={saving || eligibleProperties.length === 0}>
            {editingAd ? (
              <>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Advertisement'}
              </>
            ) : (
              <>
                <Megaphone className="mr-1.5 h-3.5 w-3.5" />
                {saving ? 'Publishing...' : 'Publish Advertisement'}
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
