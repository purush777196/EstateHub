import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Modal } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { DemoUser } from '@/types';
import PropertyCreationForm from './PropertyCreationForm';
import type { GalleryImage } from './PropertyImageGallery';
import type { PropertyInput } from './propertyValidation';

const endpoint = '/seller/properties';

export interface Listing extends Omit<PropertyInput, 'price' | 'builtUpArea' | 'amenities' | 'city' | 'state' | 'pincode' | 'furnishing'> {
  id: string;
  title: string;
  price: string;
  negotiable: boolean;
  listingType: 'SALE' | 'RENT';
  builtUpArea: string;
  furnishing: string | null;
  location: { city: string; state: string; pincode: string | null };
  amenities: { amenity: { name: string } }[];
  status: string;
  isVerified: boolean;
  images: GalleryImage[];
}

function saveDemo(input: PropertyInput, user: DemoUser) {
  const { category, addressLine, listingType, ...details } = input;
  if (category === 'COMMERCIAL') throw new Error('Choose a supported demo category');
  const city = SUPPORTED_CITIES.find(item => item.city === input.city);
  const result = usePropertyStore.getState().createProperty({
    ...details, category: category === 'OFFICE' ? 'OFFICE_SPACE' : category,
    intent: listingType === 'SALE' ? 'BUY' : 'RENT', address: addressLine,
    locality: input.pincode, lat: city?.lat ?? 0, lng: city?.lng ?? 0,
    areaUnit: 'SQ_FT', carpetArea: 0, balconies: 0, floorNumber: 0, totalFloors: 0,
    parkingSpaces: 0, constructionStatus: 'READY_TO_MOVE', propertyAgeYears: 0, facing: 'East',
    nearbyAmenities: [], images: ['/images/property-fallback.svg'], floorPlanUrl: '/images/floorplan-fallback.svg',
    ownerId: user.id, ownerName: user.name, verificationStatus: 'PENDING', listingStatus: 'DRAFT',
    negotiable: true, isFeatured: false, isLuxury: input.price >= 15000000, isTrending: false,
  });
  if (!result.ok) throw new Error(result.message);
}

export function useSellerListings() {
  const user = useAuthStore(state => state.currentUser);
  const properties = usePropertyStore(state => state.properties);
  const [remote, setRemote] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(!ENV_CONFIG.useMockApi);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (ENV_CONFIG.useMockApi || user?.role !== 'SELLER') return;
    let active = true;
    setLoading(true);
    setFailed(false);
    backendApiClient.get<Listing[]>(endpoint + '?includeArchived=true').then(result => {
      if (!active) return;
      if (!result.success || !result.data) {
        setFailed(true);
        toast.error(result.error || 'Could not load properties');
      } else setRemote(result.data);
      setLoading(false);
    });
    return () => { active = false; };
  }, [user?.id, user?.role, attempt]);

  const rows = ENV_CONFIG.useMockApi
    ? properties.filter(item => item.ownerId === user?.id)
    : remote.map(item => ({
        id: item.id, title: item.title, price: item.price, city: item.location.city,
        intent: item.listingType === 'SALE' ? 'BUY' : 'RENT', listingStatus: item.status,
        verificationStatus: item.status === 'REJECTED' ? 'REJECTED' : item.isVerified ? 'VERIFIED' : 'PENDING',
      }));

  async function transition(id: string, status: string) {
    const result = await backendApiClient.patch<Listing>('/properties/' + id + '/status', { status });
    if (!result.success) return toast.error(result.error || 'Could not update status');
    setRemote(items => items.map(item => item.id === id ? { ...item, status } : item));
    toast.success('Property status updated');
  }

  return {
    remote,
    remove: (id: string) => setRemote(items => items.filter(item => item.id !== id)),
    replace: (saved: Listing) => setRemote(items => items.map(item => item.id === saved.id ? saved : item)),
    rows, loading, failed, transition, retry: () => setAttempt(n => n + 1),
    prepend: (draft: Listing) => setRemote(items => [draft, ...items]),
  };
}

export default function CreateProperty({ prepend, onCreated }: { prepend: (draft: Listing) => void; onCreated?: () => void }) {
  const user = useAuthStore(state => state.currentUser);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  if (user?.role !== 'SELLER') return null;

  return <>
    <Button variant="secondary" onClick={() => setOpen(true)}>
      <Plus className="h-4 w-4" /> Add New Property
    </Button>
    <Modal open={open} onClose={() => !saving && setOpen(false)} title="Add New Property" maxWidth="max-w-2xl">
      <PropertyCreationForm saving={saving} onCancel={() => setOpen(false)} onSave={async input => {
        setSaving(true);
        try {
          if (ENV_CONFIG.useMockApi) saveDemo(input, user);
          else {
            const result = await backendApiClient.post<Listing>(endpoint, input);
            if (!result.success || !result.data) throw new Error(result.errors?.[0]?.message || result.error || 'Save failed');
            prepend(result.data);
          }
          onCreated?.();
          toast.success('Property saved as draft');
          setOpen(false);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Could not save property');
        } finally {
          setSaving(false);
        }
      }} />
    </Modal>
  </>;
}
