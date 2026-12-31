import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Button, Card, Input } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';

interface BuilderProfileData {
  companyName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  reraId: string;
  logoUrl: string;
  bio: string;
}

const emptyProfile: BuilderProfileData = {
  companyName: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  reraId: '',
  logoUrl: '',
  bio: '',
};

export const BuilderProfile: React.FC = () => {
  const user = useAuthStore((state) => state.currentUser);
  const [form, setForm] = useState<BuilderProfileData>(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<BuilderProfileData>('/builder/profile');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Builder profile unavailable');
      }
      setForm({ ...emptyProfile, ...result.data });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load builder profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'BUILDER') {
      void loadProfile();
    } else {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  if (user?.role !== 'BUILDER') return null;

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading company profile…</p>;
  }

  if (error) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error}</p>
        <Button variant="outline" onClick={() => void loadProfile()}>Try again</Button>
      </Card>
    );
  }

  const handleChange = (field: keyof BuilderProfileData) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await backendApiClient.put<BuilderProfileData>('/builder/profile', form);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not save company profile');
      }
      setForm({ ...emptyProfile, ...result.data });
      toast.success('Company profile saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save company profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Builder Company Profile"
        subtitle="Manage your company contact details, address, and logo URL."
      />
      <Card>
        <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-4 sm:grid-cols-2">
          <Input label="Company Name" value={form.companyName} onChange={handleChange('companyName')} required />
          <Input label="Company Email" type="email" value={form.email} onChange={handleChange('email')} required />
          <Input label="Contact Phone" value={form.phone} onChange={handleChange('phone')} required />
          <Input label="RERA Registration ID" value={form.reraId} onChange={handleChange('reraId')} />
          <Input label="City" value={form.city} onChange={handleChange('city')} />
          <Input label="State" value={form.state} onChange={handleChange('state')} />
          <div className="sm:col-span-2">
            <Input label="Company Address" value={form.address} onChange={handleChange('address')} />
          </div>
          <div className="sm:col-span-2">
            <Input label="Company Logo URL (HTTPS)" value={form.logoUrl} onChange={handleChange('logoUrl')} placeholder="https://..." />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">About Company</label>
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
              rows={3}
              value={form.bio}
              onChange={handleChange('bio')}
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <Button type="submit" variant="secondary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Company Profile'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default BuilderProfile;
