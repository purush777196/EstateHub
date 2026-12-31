import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { PageHeader } from '@/components/common';
import { Button, Card, Input } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';

export const ownerProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(150),
  phone: z.string().trim().max(30).regex(/^\+?[\d ()-]+$/, 'Enter a valid contact number')
    .refine((value) => /^\d{7,15}$/.test(value.replace(/\D/g, '')), 'Use 7 to 15 digits'),
  companyName: z.string().trim().max(180).default(''),
  reraId: z.string().trim().max(100).default(''),
  address: z.string().trim().max(500).default(''),
  city: z.string().trim().max(100).default(''),
  state: z.string().trim().max(100).default(''),
  avatarUrl: z.union([z.literal(''), z.string().trim().max(500).url().regex(/^https:\/\//i)]).default(''),
  bio: z.string().trim().max(2000).default(''),
}).strict();

export type OwnerProfileData = z.infer<typeof ownerProfileSchema>;

const emptyProfile: OwnerProfileData = {
  fullName: '',
  phone: '',
  companyName: '',
  reraId: '',
  address: '',
  city: '',
  state: '',
  avatarUrl: '',
  bio: '',
};

export const OwnerProfile: React.FC = () => {
  const user = useAuthStore((state) => state.currentUser);
  const [form, setForm] = useState<OwnerProfileData>(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState(false);

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<OwnerProfileData>('/owner/profile');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Owner profile unavailable');
      }
      setForm({ ...emptyProfile, ...result.data });
      setHasProfile(Boolean(result.data.fullName));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load owner profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'PROPERTY_OWNER') {
      void loadProfile();
    } else {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  if (user?.role !== 'PROPERTY_OWNER') return null;

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading owner profile…</p>;
  }

  if (error) {
    return (
      <Card>
        <p className="text-sm text-red-600 mb-3">{error}</p>
        <Button variant="outline" onClick={() => void loadProfile()}>Try again</Button>
      </Card>
    );
  }

  const handleChange = (field: keyof OwnerProfileData) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = ownerProfileSchema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message || 'Please check your profile details');
      return;
    }

    setSaving(true);
    try {
      const result = hasProfile
        ? await backendApiClient.put<OwnerProfileData>('/owner/profile', parsed.data)
        : await backendApiClient.post<OwnerProfileData>('/owner/profile', parsed.data);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not save owner profile');
      }
      setForm({ ...emptyProfile, ...result.data });
      setHasProfile(true);
      toast.success('Owner profile saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save owner profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Owner Profile & Settings"
        subtitle="Manage your business details and contact information."
      />
      <Card>
        <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-4 sm:grid-cols-2">
          <Input label="Full Name" value={form.fullName} onChange={handleChange('fullName')} required />
          <Input label="Contact Phone" value={form.phone} onChange={handleChange('phone')} required />
          <Input label="Company / Business Name" value={form.companyName} onChange={handleChange('companyName')} />
          <Input label="RERA / Registration ID" value={form.reraId} onChange={handleChange('reraId')} />
          <Input label="City" value={form.city} onChange={handleChange('city')} />
          <Input label="State" value={form.state} onChange={handleChange('state')} />
          <div className="sm:col-span-2">
            <Input label="Business Address" value={form.address} onChange={handleChange('address')} />
          </div>
          <div className="sm:col-span-2">
            <Input label="Avatar URL (HTTPS)" value={form.avatarUrl} onChange={handleChange('avatarUrl')} placeholder="https://..." />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">Bio / Notes</label>
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
              rows={3}
              value={form.bio}
              onChange={handleChange('bio')}
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" variant="secondary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default OwnerProfile;
