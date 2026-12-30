import {
  mapStoreEnquiryToRecord, type BuyerEnquiryRecord, type EnquiriesListPayload,
} from '@/features/buyer/services/enquiries.service';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

const endpoint = '/seller/enquiries';

function requireData<T>(result: ApiResponse<T>): T {
  if (!result.success || !result.data) throw new Error(result.errors?.[0]?.message || result.error || 'Enquiry unavailable');
  return result.data;
}

function demoInbox() {
  const user = useAuthStore.getState().currentUser;
  if (user?.role !== 'SELLER') throw new Error('Seller session required');
  const { properties, enquiries } = usePropertyStore.getState();
  const owned = new Set(properties.filter(p => p.ownerId === user.id).map(p => p.id));
  return enquiries.filter(e => e.recipientId === user.id && owned.has(e.propertyId));
}

export async function listEnquiries() {
  if (!ENV_CONFIG.useMockApi) return requireData(await backendApiClient.get<EnquiriesListPayload>(endpoint)).items;
  return demoInbox().map(mapStoreEnquiryToRecord).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getEnquiry(id: string) {
  if (!ENV_CONFIG.useMockApi) return requireData(await backendApiClient.get<BuyerEnquiryRecord>(endpoint + '/' + id));
  const item = demoInbox().find(e => e.id === id);
  if (!item) throw new Error('Enquiry not found');
  return mapStoreEnquiryToRecord(item);
}

export async function updateEnquiry(id: string, action: { kind: 'reply'; message: string } | { kind: 'close' }) {
  if (!ENV_CONFIG.useMockApi) {
    const path = endpoint + '/' + id;
    return requireData(action.kind === 'reply'
      ? await backendApiClient.post<BuyerEnquiryRecord>(path + '/reply', { message: action.message })
      : await backendApiClient.patch<BuyerEnquiryRecord>(path + '/close', {}));
  }
  if (!demoInbox().some(item => item.id === id)) throw new Error('Enquiry not found');
  const store = usePropertyStore.getState();
  const result = action.kind === 'reply' ? store.respondToEnquiry(id, action.message) : store.closeEnquiry(id);
  if (!result.ok || !result.data) throw new Error(result.message);
  return mapStoreEnquiryToRecord(result.data);
}
