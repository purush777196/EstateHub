import React, { useEffect, useState } from 'react';
import { ImagePlus, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Select, Textarea } from '@/components/ui';
import {
  createMaintenanceFormSchema,
  MAINTENANCE_CATEGORY_OPTIONS,
  MAINTENANCE_PRIORITY_OPTIONS,
  tenantMaintenanceService,
  validateMaintenanceImageFile,
} from '@/features/tenant/services/tenantMaintenance.service';
import type { MaintenanceRequest, RentalAgreement } from '@/types';

export interface MaintenanceRequestFormProps {
  agreements: RentalAgreement[];
  onCreated: (request: MaintenanceRequest) => void;
  onCancel?: () => void;
}

export const MaintenanceRequestForm: React.FC<MaintenanceRequestFormProps> = ({
  agreements,
  onCreated,
  onCancel,
}) => {
  const activeLeases = agreements.filter((a) => a.status !== 'EXPIRED');
  const [agreementId, setAgreementId] = useState(activeLeases[0]?.id ?? '');
  const [category, setCategory] = useState<
    'PLUMBING' | 'ELECTRICAL' | 'CLEANING' | 'REPAIRS' | 'OTHER'
  >('PLUMBING');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>(
    'MEDIUM',
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentBase64, setAttachmentBase64] = useState<string | undefined>();
  const [attachmentName, setAttachmentName] = useState<string | undefined>();
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!agreementId && activeLeases[0]?.id) {
      setAgreementId(activeLeases[0].id);
    }
  }, [activeLeases, agreementId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileError = validateMaintenanceImageFile(file);
    if (fileError) {
      setValidationError(fileError);
      toast.error(fileError);
      e.target.value = '';
      return;
    }

    setValidationError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentBase64(reader.result);
        setAttachmentName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const parsed = createMaintenanceFormSchema.safeParse({
      agreementId,
      title,
      description,
      category,
      priority,
      attachmentBase64,
      attachmentName,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Please check request fields.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    const res = await tenantMaintenanceService.createRequest(parsed.data);
    setSubmitting(false);

    if (!res.success || !res.data) {
      const msg = res.error ?? 'Failed to submit maintenance request.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    toast.success(res.message ?? 'Maintenance request submitted.');
    setTitle('');
    setDescription('');
    setAttachmentBase64(undefined);
    setAttachmentName(undefined);
    onCreated(res.data);
  };

  if (activeLeases.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-800">
        Maintenance requests can only be created when you have an active tenancy agreement.
      </p>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Active Property / Lease *</span>
          <Select
            aria-label="Active Tenancy"
            value={agreementId}
            onChange={(e) => setAgreementId(e.target.value)}
          >
            {activeLeases.map((lease) => (
              <option key={lease.id} value={lease.id}>
                {lease.propertyTitle}
              </option>
            ))}
          </Select>
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Category *</span>
          <Select
            aria-label="Maintenance Category"
            value={category}
            onChange={(e) =>
              setCategory(
                e.target.value as
                  | 'PLUMBING'
                  | 'ELECTRICAL'
                  | 'CLEANING'
                  | 'REPAIRS'
                  | 'OTHER',
              )
            }
          >
            {MAINTENANCE_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Priority *</span>
          <Select
            aria-label="Maintenance Priority"
            value={priority}
            onChange={(e) =>
              setPriority(
                e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT',
              )
            }
          >
            {MAINTENANCE_PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Request Title *</span>
        <Input
          aria-label="Request Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Kitchen sink pipe leak"
        />
      </label>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Description *</span>
        <Textarea
          aria-label="Request Description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the issue location, severity, and best access time..."
        />
      </label>

      <div className="space-y-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
          <ImagePlus className="h-4 w-4 text-[#059669]" />
          <span>Attach Issue Image (Optional, JPG/PNG/WebP up to 5 MB)</span>
          <input
            aria-label="Upload Maintenance Image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {attachmentBase64 && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/50">
            <img
              src={attachmentBase64}
              alt={attachmentName ?? 'Maintenance attachment preview'}
              className="h-16 w-16 rounded-lg object-cover"
            />
            <div className="flex-1 text-xs">
              <p className="font-semibold text-slate-900 dark:text-white">
                {attachmentName ?? 'image-attachment'}
              </p>
              <p className="text-[11px] text-slate-500">Preview ready for upload</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="Remove image attachment"
              onClick={() => {
                setAttachmentBase64(undefined);
                setAttachmentName(undefined);
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      {validationError && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
        >
          {validationError}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" size="sm" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" variant="secondary" disabled={submitting}>
          <Send className="h-3.5 w-3.5" />
          {submitting ? 'Submitting...' : 'Submit Maintenance Request'}
        </Button>
      </div>
    </form>
  );
};
