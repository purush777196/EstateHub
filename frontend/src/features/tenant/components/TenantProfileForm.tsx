import React, { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button, Input, Select } from '@/components/ui';
import { CATEGORY_LABELS } from '@/constants';
import {
  tenantProfileFormSchema,
  type TenantProfileDto,
  type TenantProfileFormValues,
} from '@/features/tenant/services/tenantProfile.service';

export interface TenantProfileFormProps {
  initialValues: TenantProfileDto;
  saving?: boolean;
  onSave: (values: TenantProfileFormValues) => Promise<boolean>;
  onCancel: () => void;
}

export const TenantProfileForm: React.FC<TenantProfileFormProps> = ({
  initialValues,
  saving = false,
  onSave,
  onCancel,
}) => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TenantProfileFormValues>({
    resolver: zodResolver(tenantProfileFormSchema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  const handleCancelClick = () => {
    reset(initialValues);
    onCancel();
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(onSave)(e)}
      className="space-y-4"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Full Name *</span>
          <Input aria-label="Full Name" {...register('fullName')} />
          {errors.fullName && (
            <p role="alert" className="text-xs text-red-600">
              {errors.fullName.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Phone Number *</span>
          <Input aria-label="Phone Number" {...register('phone')} />
          {errors.phone && (
            <p role="alert" className="text-xs text-red-600">
              {errors.phone.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Current City *</span>
          <Input aria-label="Current City" {...register('city')} />
          {errors.city && (
            <p role="alert" className="text-xs text-red-600">
              {errors.city.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Current Address *</span>
          <Input aria-label="Current Address" {...register('address')} />
          {errors.address && (
            <p role="alert" className="text-xs text-red-600">
              {errors.address.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Occupation *</span>
          <Input
            aria-label="Occupation"
            placeholder="e.g. Software Engineer"
            {...register('occupation')}
          />
          {errors.occupation && (
            <p role="alert" className="text-xs text-red-600">
              {errors.occupation.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Employment Details *</span>
          <Input
            aria-label="Employment Details"
            placeholder="e.g. FinStack Technologies • Full-time"
            {...register('employmentDetails')}
          />
          {errors.employmentDetails && (
            <p role="alert" className="text-xs text-red-600">
              {errors.employmentDetails.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Preferred Rental Location *</span>
          <Input
            aria-label="Preferred Rental Location"
            placeholder="e.g. Indiranagar, Bengaluru"
            {...register('preferredLocation')}
          />
          {errors.preferredLocation && (
            <p role="alert" className="text-xs text-red-600">
              {errors.preferredLocation.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Expected Move-In Date *</span>
          <Input
            type="date"
            aria-label="Expected Move-In Date"
            {...register('expectedMoveInDate')}
          />
          {errors.expectedMoveInDate && (
            <p role="alert" className="text-xs text-red-600">
              {errors.expectedMoveInDate.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Min Monthly Budget (INR) *</span>
          <Input
            type="number"
            min={0}
            aria-label="Min Monthly Budget (INR)"
            {...register('budgetMin')}
          />
          {errors.budgetMin && (
            <p role="alert" className="text-xs text-red-600">
              {errors.budgetMin.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Max Monthly Budget (INR) *</span>
          <Input
            type="number"
            min={0}
            aria-label="Max Monthly Budget (INR)"
            {...register('budgetMax')}
          />
          {errors.budgetMax && (
            <p role="alert" className="text-xs text-red-600">
              {errors.budgetMax.message}
            </p>
          )}
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Preferred Property Type</span>
          <Select
            aria-label="Preferred Property Type"
            {...register('preferredPropertyType')}
          >
            <option value="ALL">Any Property Type</option>
            <option value="APARTMENT">{CATEGORY_LABELS.APARTMENT}</option>
            <option value="INDEPENDENT_HOUSE">{CATEGORY_LABELS.INDEPENDENT_HOUSE}</option>
            <option value="VILLA">{CATEGORY_LABELS.VILLA}</option>
            <option value="OFFICE_SPACE">{CATEGORY_LABELS.OFFICE_SPACE}</option>
            <option value="WAREHOUSE">{CATEGORY_LABELS.WAREHOUSE}</option>
          </Select>
        </label>

        <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Preferred Furnishing</span>
          <Select
            aria-label="Preferred Furnishing"
            {...register('preferredFurnishing')}
          >
            <option value="ANY">Any Furnishing</option>
            <option value="UNFURNISHED">Unfurnished</option>
            <option value="SEMI_FURNISHED">Semi-Furnished</option>
            <option value="FURNISHED">Furnished</option>
          </Select>
        </label>
      </div>

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
        <Button
          type="button"
          variant="outline"
          onClick={handleCancelClick}
          disabled={saving}
        >
          <X className="h-4 w-4" /> Cancel
        </Button>
        <Button type="submit" variant="secondary" disabled={saving}>
          <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Profile'}
        </Button>
      </div>
    </form>
  );
};
