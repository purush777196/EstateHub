import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Button, Card, Input } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';

interface AgentProfileData {
  email?: string;
  fullName: string;
  phone: string;
  qualifications: string;
  companyName: string;
  reraId: string;
  city: string;
  state: string;
  avatarUrl: string;
}

const emptyProfile: AgentProfileData = {
  fullName: '',
  phone: '',
  qualifications: '',
  companyName: '',
  reraId: '',
  city: '',
  state: '',
  avatarUrl: '',
};

export const AgentProfile: React.FC = () => {
  const user = useAuthStore((state) => state.currentUser);
  const [form, setForm] = useState<AgentProfileData>(emptyProfile);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<AgentProfileData>('/agent/profile');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Agent profile unavailable');
      }
      setForm({ ...emptyProfile, ...result.data });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load agent profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'AGENT') {
      void loadProfile();
    } else {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  if (user?.role !== 'AGENT') return null;

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading agent profile…</p>;
  }

  if (error) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error}</p>
        <Button variant="outline" onClick={() => void loadProfile()}>Try again</Button>
      </Card>
    );
  }

  const handleChange = (field: keyof AgentProfileData) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { email: _email, ...payload } = form;
      const result = await backendApiClient.put<AgentProfileData>('/agent/profile', payload);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not save agent profile');
      }
      setForm({ ...emptyProfile, ...result.data });
      toast.success('Agent profile saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save agent profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agent Profile"
        subtitle="Manage your contact information and professional qualifications."
      />
      <Card>
        <form onSubmit={(e) => void handleSubmit(e)} className="grid gap-4 sm:grid-cols-2">
          <Input label="Full Name" value={form.fullName} onChange={handleChange('fullName')} required />
          <Input label="Contact Phone" value={form.phone} onChange={handleChange('phone')} required />
          <Input label="Agency / Company" value={form.companyName} onChange={handleChange('companyName')} />
          <Input label="RERA ID" value={form.reraId} onChange={handleChange('reraId')} />
          <Input label="City" value={form.city} onChange={handleChange('city')} />
          <Input label="State" value={form.state} onChange={handleChange('state')} />
          <div className="sm:col-span-2">
            <Input label="Avatar URL (HTTPS)" value={form.avatarUrl} onChange={handleChange('avatarUrl')} placeholder="https://..." />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">Qualifications & Experience</label>
            <textarea
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
              rows={3}
              value={form.qualifications}
              onChange={handleChange('qualifications')}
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

export default AgentProfile;
