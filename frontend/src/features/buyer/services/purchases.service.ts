import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';
import type { PropertyOffer } from '@/types';

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED';
export type PurchaseStatus =
  | 'BOOKING_CONFIRMED'
  | 'DOCUMENTATION_REVIEW'
  | 'LOAN_SANCTIONED'
  | 'REGISTRATION_PENDING'
  | 'COMPLETED';
export type MilestoneStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export interface DocumentationChecklistItem {
  key: string;
  label: string;
  completed: boolean;
}

export interface PurchaseMilestoneRecord {
  id: string;
  purchaseId: string;
  title: string;
  description: string;
  amount: number;
  dueDate: string;
  paidAt: string | null;
  status: MilestoneStatus;
  sortOrder: number;
}

export interface BuyerPurchaseRecord {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  propertyLocality?: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  agreedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  bookingStatus: BookingStatus;
  purchaseStatus: PurchaseStatus;
  progressPercent: number;
  documentationChecklist: DocumentationChecklistItem[];
  milestones: PurchaseMilestoneRecord[];
  purchasedAt: string;
}

export interface PurchasesListPayload {
  items: BuyerPurchaseRecord[];
  count: number;
}

export interface PurchaseMilestonesPayload {
  purchaseId: string;
  propertyTitle: string;
  agreedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  milestones: PurchaseMilestoneRecord[];
  completedCount: number;
  totalCount: number;
}

function buildPurchaseFromAcceptedOffer(
  offer: PropertyOffer,
  index: number,
): BuyerPurchaseRecord {
  const store = usePropertyStore.getState();
  const property = store.properties.find((p) => p.id === offer.propertyId);
  const agreedAmount = offer.counterAmount ?? offer.offerAmount;

  const tokenAmount = Math.round(agreedAmount * 0.1);
  const loanDisbursementAmount = Math.round(agreedAmount * 0.7);
  const possessionAmount = Math.max(0, agreedAmount - tokenAmount - loanDisbursementAmount);

  const isCompletedDeal = index % 2 === 1;
  const bookingDone = true;
  const docsDone = true;
  const loanDone = isCompletedDeal || index === 0;
  const registrationDone = isCompletedDeal;

  const milestones: PurchaseMilestoneRecord[] = [
    {
      id: `ms-${offer.id}-1`,
      purchaseId: offer.id,
      title: 'Token Booking Advance (10%)',
      description: 'Initial booking confirmation payment against accepted offer.',
      amount: tokenAmount,
      dueDate: offer.createdAt,
      paidAt: offer.createdAt,
      status: bookingDone ? 'COMPLETED' : 'PENDING',
      sortOrder: 1,
    },
    {
      id: `ms-${offer.id}-2`,
      purchaseId: offer.id,
      title: 'Loan Sanction & Agreement Tranche (70%)',
      description: 'Sale agreement execution & bank disbursement tranche.',
      amount: loanDisbursementAmount,
      dueDate: '2027-01-20',
      paidAt: loanDone ? '2026-12-28' : null,
      status: loanDone ? 'COMPLETED' : 'IN_PROGRESS',
      sortOrder: 2,
    },
    {
      id: `ms-${offer.id}-3`,
      purchaseId: offer.id,
      title: 'Final Registration & Possession (20%)',
      description: 'Sub-registrar deed registration and key handover.',
      amount: possessionAmount,
      dueDate: '2027-02-15',
      paidAt: registrationDone ? '2026-12-30' : null,
      status: registrationDone ? 'COMPLETED' : 'PENDING',
      sortOrder: 3,
    },
  ];

  const paidAmount = milestones
    .filter((m) => m.status === 'COMPLETED')
    .reduce((sum, m) => sum + m.amount, 0);

  const documentationChecklist: DocumentationChecklistItem[] = [
    { key: 'kyc', label: 'Buyer KYC & PAN Verification', completed: true },
    { key: 'sale-agreement', label: 'Sale Agreement Legal Review', completed: docsDone },
    { key: 'loan-sanction', label: 'Home Loan Sanction Letter', completed: loanDone },
    { key: 'registration', label: 'Final Deed Registration & Possession', completed: registrationDone },
  ];

  const completedSteps = documentationChecklist.filter((d) => d.completed).length;
  const progressPercent = Math.round(
    (completedSteps / documentationChecklist.length) * 100,
  );

  return {
    id: offer.id,
    propertyId: offer.propertyId,
    propertyTitle: offer.propertyTitle,
    propertyCity: property?.city ?? 'Vijayawada',
    propertyLocality: property?.locality ?? '',
    buyerId: offer.buyerId,
    buyerName: offer.buyerName,
    sellerId: offer.sellerId,
    sellerName: offer.sellerName,
    agreedAmount,
    paidAmount,
    remainingAmount: Math.max(0, agreedAmount - paidAmount),
    bookingStatus: 'CONFIRMED',
    purchaseStatus: registrationDone
      ? 'COMPLETED'
      : loanDone
      ? 'REGISTRATION_PENDING'
      : 'LOAN_SANCTIONED',
    progressPercent,
    documentationChecklist,
    milestones,
    purchasedAt: offer.createdAt,
  };
}

export const purchasesService = {
  async listPurchases(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PurchasesListPayload>> {
    if (!useMock) {
      return backendApiClient.get<PurchasesListPayload>('/buyer/purchases', {
        bypassMockGuard: true,
      });
    }

    const acceptedOffers = usePropertyStore
      .getState()
      .offers.filter((o) => o.status === 'ACCEPTED');
    const items = acceptedOffers.map((offer, idx) =>
      buildPurchaseFromAcceptedOffer(offer, idx),
    );

    return {
      success: true,
      data: {
        items,
        count: items.length,
      },
      source: 'MOCK',
    };
  },

  async getPurchaseById(
    id: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<BuyerPurchaseRecord>> {
    if (!useMock) {
      return backendApiClient.get<BuyerPurchaseRecord>(
        `/buyer/purchases/${encodeURIComponent(id)}`,
        { bypassMockGuard: true },
      );
    }

    const listRes = await purchasesService.listPurchases(true);
    const found = listRes.data?.items.find((p) => p.id === id);
    if (!found) {
      return {
        success: false,
        statusCode: 404,
        error: 'Purchase record not found.',
        source: 'MOCK',
      };
    }

    return {
      success: true,
      data: found,
      source: 'MOCK',
    };
  },

  async getPurchaseMilestones(
    id: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<PurchaseMilestonesPayload>> {
    if (!useMock) {
      return backendApiClient.get<PurchaseMilestonesPayload>(
        `/buyer/purchases/${encodeURIComponent(id)}/milestones`,
        { bypassMockGuard: true },
      );
    }

    const purchaseRes = await purchasesService.getPurchaseById(id, true);
    if (!purchaseRes.success || !purchaseRes.data) {
      return {
        success: false,
        statusCode: 404,
        error: 'Purchase record not found.',
        source: 'MOCK',
      };
    }

    const dto = purchaseRes.data;
    return {
      success: true,
      data: {
        purchaseId: dto.id,
        propertyTitle: dto.propertyTitle,
        agreedAmount: dto.agreedAmount,
        paidAmount: dto.paidAmount,
        remainingAmount: dto.remainingAmount,
        milestones: dto.milestones,
        completedCount: dto.milestones.filter((m) => m.status === 'COMPLETED').length,
        totalCount: dto.milestones.length,
      },
      source: 'MOCK',
    };
  },
};
