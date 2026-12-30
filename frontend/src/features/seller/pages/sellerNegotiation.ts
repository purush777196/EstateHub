import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { mapStoreOffer, type BuyerOfferRecord } from '@/features/buyer/services/offers.service';
import { getTodayIsoDate, mapStoreVisit, type BuyerVisitRecord } from '@/features/buyer/services/visits.service';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import { propertySchema } from './propertyValidation';

function unwrap<T>(response: ApiResponse<T>): T {
  if (!response.success || !response.data) throw new Error(response.errors?.[0]?.message || response.error || 'Request failed');
  return response.data;
}

function demoSeller() {
  const user = useAuthStore.getState().currentUser;
  if (user?.role !== 'SELLER') throw new Error('Seller session required');
  const store = usePropertyStore.getState();
  const owned = new Set(store.properties.filter(p => p.ownerId === user.id).map(p => p.id));
  return { user, store, owned };
}

export async function loadOffers() {
  if (!ENV_CONFIG.useMockApi) return unwrap(await backendApiClient.get<{ items: BuyerOfferRecord[] }>('/seller/offers')).items;
  const { user, store, owned } = demoSeller();
  return store.offers.filter(o => o.sellerId === user.id && owned.has(o.propertyId)).map(mapStoreOffer);
}

export async function loadVisits() {
  if (!ENV_CONFIG.useMockApi) return unwrap(await backendApiClient.get<{ items: BuyerVisitRecord[] }>('/seller/visits')).items;
  const { user, store, owned } = demoSeller();
  return store.visits.filter(v => v.hostId === user.id && owned.has(v.propertyId)).map(mapStoreVisit);
}

export type OfferAction = 'ACCEPT' | 'REJECT' | { counterAmount: number; message: string };
export type VisitAction = 'CONFIRM' | 'REJECT' | 'COMPLETE';

export async function decideOffer(id: string, action: OfferAction) {
  const counter = typeof action === 'object';
  if (counter && (!propertySchema.shape.price.safeParse(action.counterAmount).success ||
      !action.message.trim() || action.message.trim().length > 2000)) {
    throw new Error('Enter a positive counteroffer and a message');
  }
  if (!ENV_CONFIG.useMockApi) {
    const path = '/seller/offers/' + id;
    return unwrap(counter ? await backendApiClient.post<BuyerOfferRecord>(path + '/counter', action)
      : await backendApiClient.patch<BuyerOfferRecord>(path + '/respond', { action }));
  }
  const { user, store, owned } = demoSeller();
  const offer = store.offers.find(o => o.id === id && o.sellerId === user.id && owned.has(o.propertyId));
  if (!offer || !['SUBMITTED', 'UNDER_REVIEW'].includes(mapStoreOffer(offer).status)) {
    throw new Error('Offer is not awaiting your decision');
  }
  const result = store.updateOfferStatus(id, counter ? 'COUNTERED' : action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED',
    user.name, counter ? action.counterAmount : undefined, counter ? action.message.trim() : undefined);
  if (!result.ok || !result.data) throw new Error(result.message);
  return mapStoreOffer(result.data);
}

export async function decideVisit(id: string, action: VisitAction) {
  if (!ENV_CONFIG.useMockApi) {
    return unwrap(await backendApiClient.patch<BuyerVisitRecord>('/seller/visits/' + id + '/respond', { action }));
  }
  const { user, store, owned } = demoSeller();
  const visit = store.visits.find(v => v.id === id && v.hostId === user.id && owned.has(v.propertyId));
  if (!visit || (action === 'COMPLETE' ? visit.status !== 'CONFIRMED' : !['REQUESTED', 'RESCHEDULED'].includes(visit.status))) {
    throw new Error('Visit is not awaiting this decision');
  }
  const moving = visit.status === 'RESCHEDULED';
  if (action === 'CONFIRM') {
    if (visit.scheduledDate < getTodayIsoDate()) throw new Error('Cannot confirm a past visit');
    const overlap = store.visits.some(other => {
      const slot = other.status === 'RESCHEDULED' ? other.original : other;
      return other.id !== id && slot?.status === 'CONFIRMED' && slot.scheduledDate === visit.scheduledDate &&
        slot.timeSlot === visit.timeSlot && (other.hostId === user.id || other.propertyId === visit.propertyId ||
          other.buyerId === visit.buyerId);
    });
    if (overlap) throw new Error('A confirmed visit already occupies this slot');
  }
  const restore = moving && action === 'REJECT';
  if (restore && !visit.original) throw new Error('Original visit details unavailable. Visit left unchanged.');
  const updated: typeof visit = {
    ...visit, ...(restore ? visit.original : {}), original: undefined,
    status: restore ? visit.original!.status : action === 'REJECT' ? 'CANCELLED' : action === 'CONFIRM' ? 'CONFIRMED' : 'COMPLETED',
    sellerDecision: moving ? (restore ? 'RESCHEDULE_REJECTED' : 'RESCHEDULE_APPROVED')
      : action === 'REJECT' ? 'REJECTED' : action === 'CONFIRM' ? 'CONFIRMED' : 'COMPLETED',
  };
  usePropertyStore.setState(state => ({ visits: state.visits.map(v => v.id === id ? updated : v) }));
  return mapStoreVisit(updated);
}

export function useSellerRequests<T extends { id: string }>(load: () => Promise<T[]>) {
  const [items, setItems] = useState<T[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    load().then(rows => { if (active) setItems(rows); }).catch(error => {
      if (active) { setFailed(true); toast.error(error.message); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load, attempt]);

  async function save(task: () => Promise<T>, success: string) {
    if (busy) return false;
    setBusy(true);
    try {
      const updated = await task();
      setItems(rows => rows.map(item => item.id === updated.id ? updated : item));
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not record decision');
      return false;
    } finally { setBusy(false); }
  }
  return { items, busy, loading, failed, reload: () => refresh(n => n + 1), save };
}
