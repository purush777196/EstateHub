import { useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import type { DemoUser } from '@/types';
import { useSellerProfile } from './useSellerProfile';
import SellerProfileForm from './SellerProfileForm';

export default function SellerProfile() {
  const user = useAuthStore(state => state.currentUser);
  return user?.role === 'SELLER' ? <ProfilePage key={user.id} user={user} /> : null;
}

function ProfilePage({ user }: { user: DemoUser }) {
  const { profile, failed, reload, save, saving } = useSellerProfile(user);
  const [editing, setEditing] = useState(false);
  if (failed) return <button onClick={reload}>Unable to load profile. Try again</button>;
  if (!profile) return <p role="status">Loading seller profile…</p>;
  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <h1 className="text-2xl font-bold">Seller profile</h1>
      <SellerProfileForm key={editing ? 'edit' : 'view'} profile={profile}
        editing={editing} saving={saving} setEditing={setEditing} save={save} />
    </section>
  );
}
