import { useState } from 'react';
import { toast } from 'sonner';
import { Button, Modal } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';
import type { Listing } from './CreateProperty';
import PropertyCreationForm from './PropertyCreationForm';
import PropertyUpdateHistory, { recordDemoChanges, type Change } from './PropertyUpdateHistory';
import type { PropertyInput } from './propertyValidation';

export function initialValues(item: Listing | (Property & { state?: string; pincode?: string })): PropertyInput {
  const shared = {
    title: item.title, description: item.description, bedrooms: item.bedrooms, bathrooms: item.bathrooms,
    price: Number(item.price), builtUpArea: Number(item.builtUpArea),
  };
  if ('location' in item) return {
    ...shared, city: item.location.city, state: item.location.state, pincode: item.location.pincode ?? '',
    category: item.category, listingType: item.listingType, addressLine: item.addressLine,
    furnishing: item.furnishing === 'FURNISHED' || item.furnishing === 'SEMI_FURNISHED' ? item.furnishing : 'UNFURNISHED',
    amenities: item.amenities.map(link => link.amenity.name),
  };
  return {
    ...shared, city: item.city, state: item.state ?? SUPPORTED_CITIES.find(c => c.city === item.city)?.state ?? '',
    pincode: item.pincode ?? '', addressLine: item.address, amenities: item.amenities,
    category: item.category === 'OFFICE_SPACE' ? 'OFFICE' : item.category,
    listingType: item.intent === 'RENT' ? 'RENT' : 'SALE', furnishing: item.furnishing,
  };
}

const eligible = (status: string) => status === 'DRAFT' || status === 'REJECTED';

interface Props {
  id: string;
  status: string;
  remote?: Listing;
  replace: (item: Listing) => void;
}

export default function EditProperty({ id, status, remote, replace }: Props) {
  const [dialog, setDialog] = useState<'edit' | 'history'>();
  const [saving, setSaving] = useState(false);
  const [initial, setInitial] = useState<PropertyInput>();
  const close = () => { if (!saving) setDialog(undefined); };

  function demoItem() {
    const user = useAuthStore.getState().currentUser;
    return usePropertyStore.getState().properties.find(p =>
      user?.role === 'SELLER' && p.id === id && p.ownerId === user.id);
  }

  function openEdit() {
    const item = ENV_CONFIG.useMockApi ? demoItem() : remote;
    if (!item) return toast.error('Property unavailable');
    setInitial(initialValues(item));
    setDialog('edit');
  }

  async function save(values: PropertyInput) {
    if (!initial) return;
    const changes: Change[] = [];
    for (const field of Object.keys(initial) as (keyof PropertyInput)[]) {
      const previous = initial[field];
      const updated = values[field];
      if (JSON.stringify(previous) !== JSON.stringify(updated)) changes.push({ field, previous, updated });
    }
    if (!changes.length) return void toast.info('No changes to save');
    const patch = Object.fromEntries(changes.map(change => [change.field, change.updated]));
    setSaving(true);
    try {
      if (ENV_CONFIG.useMockApi) {
        const item = demoItem();
        if (!item || !eligible(item.listingStatus)) throw new Error('Property is no longer editable');
        const { addressLine, ...details } = patch;
        const result = usePropertyStore.getState().updateProperty(id, {
          ...details, address: values.addressLine,
          ...(item.locality === initial.pincode ? { locality: values.pincode } : {}),
        }, item.ownerId);
        if (!result.ok) throw new Error(result.message);
        recordDemoChanges(id, changes);
      } else {
        const result = await backendApiClient.patch<Listing>('/seller/properties/' + id, patch);
        if (!result.success || !result.data) throw new Error(result.errors?.[0]?.message || result.error || 'Save failed');
        replace(result.data);
      }
      toast.success('Property updated');
      setDialog(undefined);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update property');
    } finally {
      setSaving(false);
    }
  }

  return <>
    {eligible(status) && <Button size="sm" variant="outline" onClick={openEdit}>Edit Property</Button>}
    <Button size="sm" variant="outline" onClick={() => setDialog('history')}>History</Button>
    <Modal open={!!dialog} onClose={close} maxWidth="max-w-2xl"
      title={dialog === 'edit' ? 'Edit Property' : 'Property modification history'}>
      {dialog === 'edit' && initial && <PropertyCreationForm initial={initial} saving={saving} onSave={save} onCancel={close} />}
      {dialog === 'history' && <PropertyUpdateHistory id={id} />}
    </Modal>
  </>;
}
