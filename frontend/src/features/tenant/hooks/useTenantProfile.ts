import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  tenantProfileService,
  type TenantProfileDto,
  type TenantProfileFormValues,
} from '@/features/tenant/services/tenantProfile.service';

export function useTenantProfile() {
  const [profile, setProfile] = useState<TenantProfileDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await tenantProfileService.getProfile();
    if (res.success && res.data) {
      setProfile(res.data);
    } else {
      setError(res.error || 'Unable to load tenant profile.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  const updateProfile = useCallback(
    async (values: TenantProfileFormValues): Promise<boolean> => {
      setSaving(true);
      const res = await tenantProfileService.updateProfile(values);
      setSaving(false);

      if (res.success && res.data) {
        setProfile(res.data);
        toast.success(res.message || 'Tenant profile updated successfully.');
        return true;
      }

      toast.error(res.error || 'Failed to update tenant profile.');
      return false;
    },
    [],
  );

  return {
    profile,
    loading,
    saving,
    error,
    fetchProfile,
    updateProfile,
  };
}
