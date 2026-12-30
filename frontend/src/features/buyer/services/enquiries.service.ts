import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { PropertyEnquiry } from '@/types';

export type BuyerEnquiryStatus = 'PENDING' | 'RESPONDED' | 'CLOSED';

export interface EnquiryResponseItem {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  message: string;
  createdAt: string;
}

export interface BuyerEnquiryRecord {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity?: string;
  propertyImage?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  recipientId: string;
  recipientName: string;
  recipientRole: 'AGENT' | 'SELLER';
  subject: string;
  message: string;
  status: BuyerEnquiryStatus;
  responses: EnquiryResponseItem[];
  createdAt: string;
  updatedAt: string;
}

export interface EnquiriesListPayload {
  items: BuyerEnquiryRecord[];
  count: number;
}

export interface ListEnquiriesParams {
  q?: string;
  status?: 'ALL' | BuyerEnquiryStatus;
}

export const enquiryFormSchema = z.object({
  propertyId: z.string().trim().min(1, 'Please select a property'),
  subject: z
    .string()
    .trim()
    .min(3, 'Subject must be at least 3 characters')
    .max(180, 'Subject cannot exceed 180 characters'),
  message: z
    .string()
    .trim()
    .min(10, 'Message must be at least 10 characters')
    .max(2000, 'Message cannot exceed 2000 characters'),
});

export type CreateEnquiryInput = z.infer<typeof enquiryFormSchema>;

interface EnquiryMockMetadata {
  subject: string;
  recipientRole: 'AGENT' | 'SELLER';
  recipientName: string;
  recipientId: string;
  responses: EnquiryResponseItem[];
}

const mockMetadataMap = new Map<string, EnquiryMockMetadata>();

export function normalizeEnquiryStatus(status: string): BuyerEnquiryStatus {
  const upper = status.toUpperCase();
  if (upper === 'CLOSED') return 'CLOSED';
  if (upper === 'RESPONDED' || upper === 'IN_NEGOTIATION') return 'RESPONDED';
  return 'PENDING';
}

function mapStoreEnquiryToRecord(item: PropertyEnquiry): BuyerEnquiryRecord {
  const meta = mockMetadataMap.get(item.id);
  const prop = usePropertyStore.getState().properties.find((p) => p.id === item.propertyId);
  const normalizedStatus = normalizeEnquiryStatus(item.status);

  const defaultRecipientRole: 'AGENT' | 'SELLER' = prop?.agentId ? 'AGENT' : 'SELLER';
  const defaultRecipientName = prop?.agentName ?? item.recipientName;
  const defaultRecipientId = prop?.agentId ?? item.recipientId;

  const responses: EnquiryResponseItem[] = meta?.responses
    ? meta.responses
    : item.response
    ? [
        {
          id: `reply-${item.id}`,
          senderId: defaultRecipientId,
          senderName: defaultRecipientName,
          senderRole: defaultRecipientRole,
          message: item.response,
          createdAt: item.updatedAt,
        },
      ]
    : [];

  return {
    id: item.id,
    propertyId: item.propertyId,
    propertyTitle: item.propertyTitle,
    propertyCity: prop?.city ?? '',
    propertyImage: prop?.images[0] ?? '/images/property-fallback.svg',
    buyerId: item.buyerId,
    buyerName: item.buyerName,
    buyerEmail: item.buyerEmail,
    recipientId: meta?.recipientId ?? defaultRecipientId,
    recipientName: meta?.recipientName ?? defaultRecipientName,
    recipientRole: meta?.recipientRole ?? defaultRecipientRole,
    subject: meta?.subject ?? `Enquiry about ${item.propertyTitle}`,
    message: item.message,
    status: normalizedStatus,
    responses,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

export const enquiriesService = {
  async createEnquiry(
    input: CreateEnquiryInput,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerEnquiryRecord>> {
    const parsed = enquiryFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid enquiry details',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<BuyerEnquiryRecord>(
        '/buyer/enquiries',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const user = useAuthStore.getState().currentUser;
    const store = usePropertyStore.getState();
    const property = store.properties.find((p) => p.id === parsed.data.propertyId);

    if (!property) {
      return {
        success: false,
        statusCode: 404,
        error: 'Property not found.',
        source: 'MOCK',
      };
    }

    const res = store.createEnquiry({
      propertyId: parsed.data.propertyId,
      buyerId: user?.id ?? 'buyer-001',
      buyerName: user?.name ?? 'Demo Buyer',
      buyerEmail: user?.email ?? 'buyer@estatehub.demo',
      message: parsed.data.message,
    });

    if (!res.ok || !res.data) {
      return {
        success: false,
        error: res.message,
        source: 'MOCK',
      };
    }

    const recipientRole: 'AGENT' | 'SELLER' = property.agentId ? 'AGENT' : 'SELLER';
    const recipientName = property.agentName ?? property.ownerName;
    const recipientId = property.agentId ?? property.ownerId;

    mockMetadataMap.set(res.data.id, {
      subject: parsed.data.subject,
      recipientRole,
      recipientName,
      recipientId,
      responses: [],
    });

    return {
      success: true,
      statusCode: 201,
      message: `Enquiry routed to ${recipientRole === 'AGENT' ? 'assigned agent' : 'seller'} ${recipientName}.`,
      data: mapStoreEnquiryToRecord(res.data),
      source: 'MOCK',
    };
  },

  async listEnquiries(
    params: ListEnquiriesParams = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<EnquiriesListPayload>> {
    const q = (params.q ?? '').trim();
    const status = params.status ?? 'ALL';

    if (!useMock) {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (status !== 'ALL') qs.set('status', status);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return backendApiClient.get<EnquiriesListPayload>(`/buyer/enquiries${suffix}`, {
        bypassMockGuard: true,
      });
    }

    const qLower = q.toLowerCase();
    const all = usePropertyStore.getState().enquiries.map(mapStoreEnquiryToRecord);
    const filtered = all.filter((item) => {
      if (status !== 'ALL' && item.status !== status) return false;
      if (!qLower) return true;
      return (
        item.propertyTitle.toLowerCase().includes(qLower) ||
        item.subject.toLowerCase().includes(qLower) ||
        item.message.toLowerCase().includes(qLower) ||
        item.recipientName.toLowerCase().includes(qLower)
      );
    });

    return {
      success: true,
      data: {
        items: filtered,
        count: filtered.length,
      },
      source: 'MOCK',
    };
  },

  async getEnquiryById(
    id: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerEnquiryRecord>> {
    if (!useMock) {
      return backendApiClient.get<BuyerEnquiryRecord>(
        `/buyer/enquiries/${encodeURIComponent(id)}`,
        { bypassMockGuard: true },
      );
    }

    const found = usePropertyStore.getState().enquiries.find((e) => e.id === id);
    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Enquiry not found',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      data: mapStoreEnquiryToRecord(found),
      source: 'MOCK',
    };
  },
};
