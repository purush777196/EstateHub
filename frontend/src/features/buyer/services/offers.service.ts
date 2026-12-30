import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { OfferStatus, PropertyOffer } from '@/types';

export type BuyerOfferStatus = OfferStatus | 'WITHDRAWN';

export interface OfferTimelineItem {
  id?: string;
  date: string;
  actor: string;
  action: string;
  amount?: number;
  note?: string;
}

export interface BuyerOfferRecord {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity?: string;
  askingPrice: number;
  offerAmount: number;
  counterAmount?: number;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  status: BuyerOfferStatus;
  message: string;
  timeline: OfferTimelineItem[];
  createdAt: string;
}

export interface OffersListPayload {
  items: BuyerOfferRecord[];
  count: number;
}

export const createOfferFormSchema = z.object({
  propertyId: z.string().trim().min(1, 'Please select a property'),
  offerAmount: z.coerce
    .number({ invalid_type_error: 'Offer amount must be a valid number' })
    .finite('Offer amount must be finite')
    .positive('Offer amount must be greater than 0'),
  message: z.string().trim().max(1000, 'Message cannot exceed 1000 characters').optional(),
});

export const counterofferResponseSchema = z
  .object({
    action: z.enum(['ACCEPT', 'REJECT', 'COUNTER']),
    counterAmount: z.coerce.number().positive('Counteroffer amount must be greater than 0').optional(),
    message: z.string().trim().max(1000).optional(),
  })
  .refine(
    (data) =>
      data.action !== 'COUNTER' ||
      (data.counterAmount !== undefined && data.counterAmount > 0),
    {
      message: 'Please enter a positive counteroffer amount.',
      path: ['counterAmount'],
    },
  );

export type CreateOfferInput = z.infer<typeof createOfferFormSchema>;
export type RespondToCounterInput = z.infer<typeof counterofferResponseSchema>;

const ACTIVE_OFFER_STATUSES: BuyerOfferStatus[] = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'COUNTERED',
];

const withdrawnOfferIds = new Set<string>();
const extendedOfferOverrides = new Map<string, Partial<BuyerOfferRecord>>();

export function isOfferEligibleForWithdraw(status: BuyerOfferStatus): boolean {
  return ACTIVE_OFFER_STATUSES.includes(status);
}

function mapStoreOffer(offer: PropertyOffer): BuyerOfferRecord {
  const override = extendedOfferOverrides.get(offer.id);
  const prop = usePropertyStore.getState().properties.find((p) => p.id === offer.propertyId);
  const status: BuyerOfferStatus = withdrawnOfferIds.has(offer.id)
    ? 'WITHDRAWN'
    : override?.status ?? offer.status;

  return {
    id: offer.id,
    propertyId: offer.propertyId,
    propertyTitle: offer.propertyTitle,
    propertyCity: prop?.city ?? '',
    askingPrice: offer.askingPrice,
    offerAmount: override?.offerAmount ?? offer.offerAmount,
    counterAmount: override?.counterAmount ?? offer.counterAmount,
    buyerId: offer.buyerId,
    buyerName: offer.buyerName,
    sellerId: offer.sellerId,
    sellerName: offer.sellerName,
    status,
    message: override?.message ?? offer.notes,
    timeline: override?.timeline ?? offer.timeline,
    createdAt: offer.createdAt,
  };
}

export const offersService = {
  async listOffers(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<OffersListPayload>> {
    if (!useMock) {
      return backendApiClient.get<OffersListPayload>('/buyer/offers', {
        bypassMockGuard: true,
      });
    }

    const items = usePropertyStore.getState().offers.map(mapStoreOffer);
    return {
      success: true,
      data: {
        items,
        count: items.length,
      },
      source: 'MOCK',
    };
  },

  async getOfferById(
    offerId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerOfferRecord>> {
    if (!useMock) {
      return backendApiClient.get<BuyerOfferRecord>(
        `/buyer/offers/${encodeURIComponent(offerId)}`,
        { bypassMockGuard: true },
      );
    }

    const found = usePropertyStore.getState().offers.find((o) => o.id === offerId);
    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Purchase offer not found',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      data: mapStoreOffer(found),
      source: 'MOCK',
    };
  },

  async createOffer(
    input: CreateOfferInput,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerOfferRecord>> {
    const parsed = createOfferFormSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid offer amount',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<BuyerOfferRecord>('/buyer/offers', parsed.data, {
        bypassMockGuard: true,
      });
    }

    const user = useAuthStore.getState().currentUser;
    const buyerId = user?.id ?? 'buyer-001';
    const buyerName = user?.name ?? 'Demo Buyer';
    const store = usePropertyStore.getState();

    const property = store.properties.find((p) => p.id === parsed.data.propertyId);
    if (!property) {
      return {
        success: false,
        statusCode: 404,
        error: 'Property not found',
        source: 'MOCK',
      };
    }

    if (property.intent === 'RENT') {
      return {
        success: false,
        statusCode: 400,
        error: 'Purchase offers can only be submitted on sale properties.',
        source: 'MOCK',
      };
    }

    const existingActive = store.offers
      .map(mapStoreOffer)
      .find(
        (o) =>
          o.propertyId === parsed.data.propertyId &&
          o.buyerId === buyerId &&
          ACTIVE_OFFER_STATUSES.includes(o.status),
      );

    if (existingActive) {
      return {
        success: false,
        statusCode: 409,
        error: 'You already have an active offer on this property.',
        source: 'MOCK',
      };
    }

    const res = store.submitOffer({
      propertyId: parsed.data.propertyId,
      buyerId,
      buyerName,
      offerAmount: parsed.data.offerAmount,
      financingType: 'HOME_LOAN',
      notes: parsed.data.message || '',
    });

    if (!res.ok || !res.data) {
      return {
        success: false,
        statusCode: 400,
        error: res.message,
        source: 'MOCK',
      };
    }

    return {
      success: true,
      statusCode: 201,
      message: 'Purchase offer submitted successfully.',
      data: mapStoreOffer(res.data),
      source: 'MOCK',
    };
  },

  async withdrawOffer(
    offerId: string,
    reason?: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerOfferRecord>> {
    if (!useMock) {
      return backendApiClient.patch<BuyerOfferRecord>(
        `/buyer/offers/${encodeURIComponent(offerId)}/withdraw`,
        { reason },
        { bypassMockGuard: true },
      );
    }

    const store = usePropertyStore.getState();
    const existing = store.offers.find((o) => o.id === offerId);
    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Purchase offer not found.',
        source: 'MOCK',
      };
    }

    const mapped = mapStoreOffer(existing);
    if (!isOfferEligibleForWithdraw(mapped.status)) {
      return {
        success: false,
        statusCode: 400,
        error: `Cannot withdraw an offer with status ${mapped.status}.`,
        source: 'MOCK',
      };
    }

    const user = useAuthStore.getState().currentUser;
    const actorName = user?.name ?? existing.buyerName;
    withdrawnOfferIds.add(offerId);
    extendedOfferOverrides.set(offerId, {
      ...extendedOfferOverrides.get(offerId),
      status: 'WITHDRAWN',
      timeline: [
        ...mapped.timeline,
        {
          date: new Date().toISOString().slice(0, 10),
          actor: actorName,
          action: 'Withdrew purchase offer',
          note: reason,
        },
      ],
    });

    return {
      success: true,
      statusCode: 200,
      message: 'Purchase offer withdrawn.',
      data: mapStoreOffer(existing),
      source: 'MOCK',
    };
  },

  async respondToCounteroffer(
    offerId: string,
    input: RespondToCounterInput,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerOfferRecord>> {
    const parsed = counterofferResponseSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid counteroffer response',
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<BuyerOfferRecord>(
        `/buyer/offers/${encodeURIComponent(offerId)}/respond`,
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const store = usePropertyStore.getState();
    const existing = store.offers.find((o) => o.id === offerId);
    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Purchase offer not found.',
        source: 'MOCK',
      };
    }

    const mapped = mapStoreOffer(existing);
    if (mapped.status !== 'COUNTERED') {
      return {
        success: false,
        statusCode: 400,
        error: `Cannot respond to counteroffer when status is ${mapped.status}.`,
        source: 'MOCK',
      };
    }

    const user = useAuthStore.getState().currentUser;
    const actorName = user?.name ?? existing.buyerName;

    if (parsed.data.action === 'ACCEPT') {
      const acceptedAmount = mapped.counterAmount ?? mapped.offerAmount;
      const res = store.updateOfferStatus(offerId, 'ACCEPTED', actorName);
      if (!res.ok) {
        return { success: false, statusCode: 400, error: res.message, source: 'MOCK' };
      }
      extendedOfferOverrides.set(offerId, {
        ...extendedOfferOverrides.get(offerId),
        offerAmount: acceptedAmount,
      });
      return {
        success: true,
        message: 'Counteroffer accepted!',
        data: mapStoreOffer(usePropertyStore.getState().offers.find((o) => o.id === offerId)!),
        source: 'MOCK',
      };
    }

    if (parsed.data.action === 'REJECT') {
      const res = store.updateOfferStatus(offerId, 'REJECTED', actorName);
      if (!res.ok) {
        return { success: false, statusCode: 400, error: res.message, source: 'MOCK' };
      }
      return {
        success: true,
        message: 'Counteroffer declined.',
        data: mapStoreOffer(usePropertyStore.getState().offers.find((o) => o.id === offerId)!),
        source: 'MOCK',
      };
    }

    // COUNTER action: revise offer amount and move to UNDER_REVIEW
    const revisedAmount = parsed.data.counterAmount!;
    const res = store.updateOfferStatus(offerId, 'UNDER_REVIEW', actorName);
    if (!res.ok) {
      return { success: false, statusCode: 400, error: res.message, source: 'MOCK' };
    }
    const updatedStoreOffer = usePropertyStore.getState().offers.find((o) => o.id === offerId)!;
    extendedOfferOverrides.set(offerId, {
      ...extendedOfferOverrides.get(offerId),
      offerAmount: revisedAmount,
      timeline: [
        ...mapped.timeline,
        {
          date: new Date().toISOString().slice(0, 10),
          actor: actorName,
          action: `Submitted revised counteroffer of Rs. ${revisedAmount.toLocaleString('en-IN')}`,
          amount: revisedAmount,
          note: parsed.data.message,
        },
      ],
    });
    return {
      success: true,
      message: 'Revised counteroffer sent to seller.',
      data: mapStoreOffer(updatedStoreOffer),
      source: 'MOCK',
    };
  },
};
