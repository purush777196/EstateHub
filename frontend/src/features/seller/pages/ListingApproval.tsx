import { useState } from 'react';
import { toast } from 'sonner';
import { Button, Modal } from '@/components/ui';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import ApprovalTimeline from './ApprovalTimeline';
import type { Listing } from './CreateProperty';
import { initialValues } from './EditProperty';
import { labels } from './PropertyCreationForm';
import { propertySchema, type PropertyInput } from './propertyValidation';

interface Props {
  id: string;
  status: string;
  replace: (listing: Listing) => void;
}

export default function ListingApproval({ id, status, replace }: Props) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      if (ENV_CONFIG.useMockApi) {
        const user = useAuthStore.getState().currentUser;
        const store = usePropertyStore.getState();
        const item = store.properties.find(row => row.id === id && row.ownerId === user?.id);
        if (!item || user?.role !== 'SELLER') throw new Error('Listing unavailable');
        const parsed = propertySchema.safeParse(initialValues(item));
        const missing = parsed.success ? [] : parsed.error.issues.map(issue => labels[issue.path[0] as keyof PropertyInput]);
        if (!item.images.some(url => url && url !== '/images/property-fallback.svg')) missing.push('Property image');
        if (missing.length) throw new Error('Complete these details before submitting: ' + missing.join(', '));
        const result = store.transitionListingStatus(id, 'PENDING_APPROVAL', user.name, 'SELLER');
        if (!result.ok) throw new Error(result.message);
      } else {
        const result = await backendApiClient.post<Listing>('/seller/properties/' + id + '/submit', {});
        if (!result.success || !result.data) {
          throw new Error(result.errors?.map(issue => issue.message).join(', ') || result.error || 'Could not submit listing');
        }
        replace(result.data);
      }
      toast.success('Listing submitted for approval');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not submit listing';
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return <>
    {(status === 'DRAFT' || status === 'REJECTED') &&
      <Button size="sm" variant="secondary" disabled={saving} onClick={submit}>
        {saving ? 'Submitting…' : status === 'REJECTED' ? 'Resubmit for approval' : 'Submit for approval'}
      </Button>}
    <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
      {status === 'REJECTED' ? 'Rejection reason & history' : 'Approval history'}
    </Button>
    {error && <p role="alert" className="w-full whitespace-normal text-xs text-red-600">{error}</p>}
    <Modal open={open} onClose={() => setOpen(false)} title="Approval history">
      {open && <ApprovalTimeline id={id} status={status} />}
    </Modal>
  </>;
}
