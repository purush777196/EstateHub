import React, { useState } from 'react';
import { Briefcase, Calendar, Edit3, Home, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { Avatar, Badge, Button, Card, ErrorState, ProgressBar, Skeleton } from '@/components/ui';
import { CATEGORY_LABELS } from '@/constants';
import { TenantProfileForm } from '@/features/tenant/components/TenantProfileForm';
import { useTenantProfile } from '@/features/tenant/hooks/useTenantProfile';
import type { TenantProfileFormValues } from '@/features/tenant/services/tenantProfile.service';
import type { PropertyCategory } from '@/types';
import { formatINR } from '@/utils';

export const TenantProfile: React.FC = () => {
  const { profile, loading, saving, error, fetchProfile, updateProfile } = useTenantProfile();
  const [editing, setEditing] = useState(false);

  const handleSave = async (values: TenantProfileFormValues): Promise<boolean> => {
    const ok = await updateProfile(values);
    if (ok) {
      setEditing(false);
    }
    return ok;
  };

  if (loading) {
    return (
      <div className="space-y-4" aria-label="Loading tenant profile">
        <Skeleton className="h-14 w-72" />
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <ErrorState
        title="Tenant Profile Unavailable"
        message={error ?? 'Could not load tenant profile details.'}
        onRetry={() => void fetchProfile()}
      />
    );
  }

  const propertyTypeLabel =
    profile.preferredPropertyType === 'ALL'
      ? 'Any Property Type'
      : CATEGORY_LABELS[profile.preferredPropertyType as PropertyCategory] ??
        profile.preferredPropertyType;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenant Profile & Rental Preferences"
        subtitle="Manage your personal details, employment info, and rental search criteria."
        actions={
          !editing && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Edit3 className="h-4 w-4" /> Edit Profile
            </Button>
          )
        }
      />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar name={profile.fullName || 'Tenant'} size="lg" />
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {profile.fullName || 'Tenant'}
              </h3>
              <p className="text-xs text-slate-500">{profile.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <Badge variant="success">
                  <ShieldCheck className="h-3 w-3" /> Verified Tenant Account
                </Badge>
                <Badge variant="gold" >
                  <span data-testid="tenant-profile-completion">
                    {profile.completionPercent}% Complete
                  </span>
                </Badge>
              </div>
            </div>
          </div>
        </div>

        <ProgressBar
          value={profile.completionPercent}
          label={`Profile Completion (${profile.completionPercent}%)`}
        />
      </Card>

      {editing ? (
        <Card className="space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Edit Tenant Profile
          </h3>
          <TenantProfileForm
            initialValues={profile}
            saving={saving}
            onSave={handleSave}
            onCancel={() => setEditing(false)}
          />
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Identity &amp; Employment
            </h3>
            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#059669]" />
                <span>
                  Phone: <strong className="text-slate-900 dark:text-white">{profile.phone}</strong>
                </span>
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#D4AF37]" />
                <span>
                  Address:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {profile.address}, {profile.city}
                  </strong>
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-[#059669]" />
                <span>
                  Occupation:{' '}
                  <strong className="text-slate-900 dark:text-white">{profile.occupation}</strong>
                </span>
              </p>
              <p className="rounded-xl bg-slate-50 p-3 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                Employment: <strong>{profile.employmentDetails}</strong>
              </p>
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Rental Preferences
            </h3>
            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#059669]" />
                <span>
                  Preferred Location:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {profile.preferredLocation}
                  </strong>
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Home className="h-4 w-4 text-[#D4AF37]" />
                <span>
                  Property &amp; Furnishing:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {propertyTypeLabel} &bull; {profile.preferredFurnishing.replace(/_/g, ' ')}
                  </strong>
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#059669]" />
                <span>
                  Expected Move-In:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {profile.expectedMoveInDate}
                  </strong>
                </span>
              </p>
              <p className="rounded-xl bg-emerald-50/70 p-3 font-semibold text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                Monthly Rental Budget: {formatINR(profile.budgetMin, 'RENT')} &ndash;{' '}
                {formatINR(profile.budgetMax, 'RENT')}
              </p>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
