import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import type { DemoUser } from '@/types';

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(150),
  phone: z.string().trim().max(30).regex(/^\+?[\d ()-]+$/, 'Enter a valid contact number')
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, '')), 'Use 7 to 15 digits'),
  companyName: z.string().trim().max(180),
  sellerType: z.enum(['Individual', 'Agent', 'Builder', 'Company']),
  address: z.string().trim().max(500),
  city: z.string().trim().max(100),
  state: z.string().trim().max(100),
  avatarUrl: z.union([z.literal(''), z.string().trim().max(500).url().regex(/^https:\/\//i)]),
  bio: z.string().trim().max(2000),
}).strict();

export type Profile = Record<keyof z.infer<typeof profileSchema>, string>;

async function request(user: DemoUser, values?: Profile): Promise<Profile> {
  if (ENV_CONFIG.useMockApi) {
    const key = 'estatehub-seller-profile:' + user.id;
    if (values) {
      localStorage.setItem(key, JSON.stringify(values));
      return values;
    }
    const stored = localStorage.getItem(key);
    return {
      companyName: '', sellerType: '', address: '', state: '', bio: '',
      fullName: user.name, phone: user.phone ?? '', city: user.city ?? '',
      avatarUrl: user.avatar?.startsWith('https://') ? user.avatar : '',
      ...(stored ? JSON.parse(stored) : {}),
    };
  }
  const result = values
    ? await backendApiClient.put<Profile>('/seller/profile', values)
    : await backendApiClient.get<Profile>('/seller/profile');
  if (!result.success || !result.data) {
    throw new Error(result.errors?.[0]?.message || result.error || 'Seller profile unavailable');
  }
  return result.data;
}

export function useSellerProfile(user: DemoUser) {
  const [profile, setProfile] = useState<Profile>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    request(user).then(data => {
      if (active) setProfile(data);
    }).catch(() => {
      if (active) {
        setFailed(true);
        toast.error('Could not load seller profile');
      }
    });
    return () => { active = false; };
  }, [user, attempt]);

  async function save(values: Profile) {
    setSaving(true);
    try {
      const saved = await request(user, values);
      setProfile(saved);
      const auth = useAuthStore.getState();
      if (auth.currentUser?.id === user.id && ENV_CONFIG.useMockApi) {
        auth.updateCurrentUser({
          name: saved.fullName, phone: saved.phone, city: saved.city,
          avatar: saved.avatarUrl || (user.avatar?.startsWith('data:') ? user.avatar : ''),
        });
      }
      toast.success('Seller profile saved');
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save profile');
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { profile, saving, save, failed, reload: () => retry(n => n + 1) };
}
