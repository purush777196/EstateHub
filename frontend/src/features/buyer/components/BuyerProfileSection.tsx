import React, { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell, CheckCircle2, Edit3, MapPin, Save, ShieldCheck, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Avatar, Badge, Button, Card, ErrorState, Input, Select, Skeleton } from '@/components/ui';
import { CATEGORY_LABELS, SUPPORTED_CITIES } from '@/constants';
import {
  buyerProfileFormSchema,
  buyerProfileService,
  type BuyerProfileDto,
  type BuyerProfileFormValues,
} from '@/features/buyer/services/buyerProfileService';
import { useAuthStore } from '@/store/authStore';
import { formatINR } from '@/utils';

export const BuyerProfileSection: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const [profile, setProfile] = useState<BuyerProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [priceDropAlerts, setPriceDropAlerts] = useState(true);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<BuyerProfileFormValues>({
    resolver: zodResolver(buyerProfileFormSchema),
  });

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await buyerProfileService.getProfile();
    if (res.success && res.data) {
      setProfile(res.data);
      reset(res.data);
    } else {
      setLoadError(res.error || 'Failed to load buyer profile.');
    }
    setLoading(false);
  }, [reset]);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  const onSubmit = async (values: BuyerProfileFormValues) => {
    const res = await buyerProfileService.updateProfile(values);
    if (res.success && res.data) {
      setProfile(res.data);
      reset(res.data);
      setEditing(false);
      toast.success(res.message || 'Buyer profile and preferences saved.');
    } else {
      toast.error(res.error || 'Could not update buyer profile.');
    }
  };

  const handleCancel = () => {
    if (profile) {
      reset(profile);
    }
    setEditing(false);
    toast.info('Unsaved profile changes discarded.');
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <ErrorState
        title="Unable to load Buyer Profile"
        message={loadError ?? 'Profile data unavailable.'}
        onRetry={() => void fetchProfile()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Buyer Profile & Preferences"
        subtitle="Manage your contact details, target budget, property type, and notification alerts."
        actions={
          !editing && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Edit3 className="h-4 w-4" /> Edit Profile &amp; Preferences
            </Button>
          )
        }
      />

      {/* Profile Overview Card */}
      <Card className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar src={currentUser?.avatar} name={profile.fullName} size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {profile.fullName}
              </h2>
              <Badge variant="success">
                <ShieldCheck className="h-3.5 w-3.5" /> Buyer Account
              </Badge>
            </div>
            <p className="text-xs text-slate-500">{profile.email} &bull; {profile.phone}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
              <MapPin className="h-3.5 w-3.5 text-[#059669]" />
              {profile.address}, {profile.city}
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/60">
          <p className="text-slate-500">Target Budget Range</p>
          <p className="font-display text-base font-bold text-[#059669]">
            {formatINR(profile.budgetMin)} – {formatINR(profile.budgetMax)}
          </p>
          <p className="mt-0.5 text-slate-500">
            {profile.preferredBedrooms} BHK &bull;{' '}
            {profile.preferredPropertyType === 'ALL'
              ? 'Any Type'
              : CATEGORY_LABELS[profile.preferredPropertyType]}{' '}
            in {profile.preferredLocation}
          </p>
        </div>
      </Card>

      {editing ? (
        <Card>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold">
                Full Name *
                <Input {...register('fullName')} className="mt-1" />
                {errors.fullName && (
                  <p className="mt-1 text-[11px] text-[#DC2626]">{errors.fullName.message}</p>
                )}
              </label>

              <label className="text-xs font-semibold">
                Phone Number *
                <Input {...register('phone')} className="mt-1" />
                {errors.phone && (
                  <p className="mt-1 text-[11px] text-[#DC2626]">{errors.phone.message}</p>
                )}
              </label>

              <label className="text-xs font-semibold">
                Current City *
                <Select {...register('city')} className="mt-1">
                  {SUPPORTED_CITIES.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}
                    </option>
                  ))}
                </Select>
                {errors.city && (
                  <p className="mt-1 text-[11px] text-[#DC2626]">{errors.city.message}</p>
                )}
              </label>

              <label className="text-xs font-semibold">
                Address *
                <Input {...register('address')} className="mt-1" />
                {errors.address && (
                  <p className="mt-1 text-[11px] text-[#DC2626]">{errors.address.message}</p>
                )}
              </label>

              <label className="text-xs font-semibold">
                Preferred Property Type
                <Select {...register('preferredPropertyType')} className="mt-1">
                  <option value="ALL">All Property Types</option>
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </label>

              <label className="text-xs font-semibold">
                Preferred Location *
                <Select {...register('preferredLocation')} className="mt-1">
                  {SUPPORTED_CITIES.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}
                    </option>
                  ))}
                </Select>
                {errors.preferredLocation && (
                  <p className="mt-1 text-[11px] text-[#DC2626]">
                    {errors.preferredLocation.message}
                  </p>
                )}
              </label>

              <label className="text-xs font-semibold">
                Minimum Budget (INR)
                <Input type="number" {...register('budgetMin')} className="mt-1" />
                {errors.budgetMin && (
                  <p className="mt-1 text-[11px] text-[#DC2626]">{errors.budgetMin.message}</p>
                )}
              </label>

              <label className="text-xs font-semibold">
                Maximum Budget (INR)
                <Input type="number" {...register('budgetMax')} className="mt-1" />
                {errors.budgetMax && (
                  <p className="mt-1 text-[11px] text-[#DC2626]">{errors.budgetMax.message}</p>
                )}
              </label>

              <label className="text-xs font-semibold">
                Bedroom Preference
                <Select {...register('preferredBedrooms')} className="mt-1">
                  <option value={0}>Plot / Commercial (0 BHK)</option>
                  <option value={1}>1+ BHK</option>
                  <option value={2}>2+ BHK</option>
                  <option value={3}>3+ BHK</option>
                  <option value={4}>4+ BHK</option>
                </Select>
              </label>

              <label className="text-xs font-semibold">
                Furnishing Preference
                <Select {...register('preferredFurnishing')} className="mt-1">
                  <option value="ANY">Any Furnishing</option>
                  <option value="FURNISHED">Furnished</option>
                  <option value="SEMI_FURNISHED">Semi-Furnished</option>
                  <option value="UNFURNISHED">Unfurnished</option>
                </Select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={handleCancel}>
                <X className="h-4 w-4" /> Cancel
              </Button>
              <Button type="submit" variant="secondary" disabled={isSubmitting || !isDirty}>
                <Save className="h-4 w-4" /> {isSubmitting ? 'Saving...' : 'Save Preferences'}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-3 text-xs">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Saved Search Preferences
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-slate-500">Property Type</p>
                <p className="font-semibold">
                  {profile.preferredPropertyType === 'ALL'
                    ? 'All Types'
                    : CATEGORY_LABELS[profile.preferredPropertyType]}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Preferred Location</p>
                <p className="font-semibold">{profile.preferredLocation}</p>
              </div>
              <div>
                <p className="text-slate-500">Bedrooms</p>
                <p className="font-semibold">{profile.preferredBedrooms}+ BHK</p>
              </div>
              <div>
                <p className="text-slate-500">Furnishing</p>
                <p className="font-semibold">{profile.preferredFurnishing.replace(/_/g, ' ')}</p>
              </div>
            </div>
          </Card>

          <Card className="space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#059669]" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Notification Preferences
              </h3>
            </div>
            <label className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
              <span>Enquiry &amp; visit confirmation emails</span>
              <input
                type="checkbox"
                checked={emailAlerts}
                onChange={(e) => {
                  setEmailAlerts(e.target.checked);
                  toast.success('Notification preference updated.');
                }}
                className="accent-[#059669]"
              />
            </label>
            <label className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 dark:border-slate-800">
              <span>Price drop &amp; new launch alerts</span>
              <input
                type="checkbox"
                checked={priceDropAlerts}
                onChange={(e) => {
                  setPriceDropAlerts(e.target.checked);
                  toast.success('Alert preference updated.');
                }}
                className="accent-[#059669]"
              />
            </label>
            <p className="inline-flex items-center gap-1 text-[11px] text-[#059669]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Synced with Buyer recommendations
            </p>
          </Card>
        </div>
      )}
    </div>
  );
};
