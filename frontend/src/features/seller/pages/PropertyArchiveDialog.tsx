import { useState } from 'react';
import { toast } from 'sonner';
import { Button, Modal } from '@/components/ui';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Listing } from './CreateProperty';

const actions = {
  archive: {
    label: 'Archive Property', success: 'Property archived',
    description: 'This removes the listing from public search. You can restore it as a draft. Its history and related records will be kept.',
  },
  restore: {
    label: 'Restore as Draft', success: 'Property restored as a draft',
    description: 'The property will return to your current listings as an unpublished draft. It must be approved again before publishing.',
  },
  delete: {
    label: 'Delete Draft', success: 'Draft permanently deleted',
    description: 'This permanently deletes the draft. You cannot undo this action. Archive it instead if you might need it later.',
  },
};

export type ArchiveRequest = { id: string; title: string; action: keyof typeof actions };

function applyDemo({ id, action }: ArchiveRequest) {
  const user = useAuthStore.getState().currentUser;
  const store = usePropertyStore.getState();
  const item = store.properties.find(p => p.id === id && p.ownerId === user?.id);
  if (!item || user?.role !== 'SELLER') throw new Error('Property not found');
  if (action === 'delete') {
    const links = [store.transactions, store.offers, store.enquiries, store.visits, store.rentalApplications,
      store.rentalAgreements, store.maintenanceRequests, store.legalDocuments, store.legalDisputes, store.verifications];
    if (links.some(records => records.some(record => record.propertyId === id))) {
      throw new Error('This draft has linked records. Archive it instead.');
    }
    const result = store.deleteDraftProperty(id);
    if (!result.ok) throw new Error(result.message);
    return;
  }
  if ((action === 'restore') !== (item.listingStatus === 'ARCHIVED')) {
    throw new Error('Listing status changed. Check your listings.');
  }
  const result = store.transitionListingStatus(id, action === 'archive' ? 'ARCHIVED' : 'DRAFT', user.name, 'SELLER');
  if (!result.ok) throw new Error(result.message);
  if (action === 'restore') store.updateProperty(id, { verificationStatus: 'PENDING', isFeatured: false });
}

interface Props {
  request: ArchiveRequest;
  close: () => void;
  replace: (item: Listing) => void;
  remove: (id: string) => void;
}

export default function PropertyArchiveDialog({ request, close, replace, remove }: Props) {
  const [busy, setBusy] = useState(false);
  const { action, title, id } = request;
  const copy = actions[action];

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      if (ENV_CONFIG.useMockApi) applyDemo(request);
      else {
        const path = '/seller/properties/' + id;
        if (action === 'delete') {
          const result = await backendApiClient.delete(path);
          if (!result.success) throw new Error(result.error || 'Could not delete draft');
          remove(id);
        } else {
          const result = await backendApiClient.patch<Listing>(path + '/' + action);
          if (!result.success || !result.data) throw new Error(result.error || 'Could not change listing status');
          replace(result.data);
        }
      }
      toast.success(copy.success);
      close();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update property');
    } finally {
      setBusy(false);
    }
  }

  return <Modal open onClose={() => !busy && close()} title={copy.label + '?'} maxWidth="max-w-md">
    <p className="break-words font-semibold">{title}</p>
    <p className="mt-2 text-sm">{copy.description}</p>
    <div className="mt-6 flex justify-end gap-3">
      <Button variant="outline" disabled={busy} onClick={close}>Cancel</Button>
      <Button variant={action === 'delete' ? 'danger' : 'secondary'} disabled={busy} onClick={confirm}>
        {busy ? 'Working…' : copy.label}
      </Button>
    </div>
  </Modal>;
}
