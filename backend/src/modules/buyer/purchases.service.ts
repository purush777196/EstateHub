import { MilestoneStatus, Prisma, type UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export interface DocumentationChecklistItem {
  key: string;
  label: string;
  completed: boolean;
}

const PURCHASE_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      location: { select: { city: true, locality: true } },
    },
  },
  buyer: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
  seller: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
  milestones: {
    orderBy: { sortOrder: 'asc' as const },
  },
} satisfies Prisma.PropertyPurchaseInclude;

type PurchaseWithRelations = Prisma.PropertyPurchaseGetPayload<{
  include: typeof PURCHASE_INCLUDE;
}>;

function normalizeChecklist(raw: Prisma.JsonValue): DocumentationChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is Prisma.JsonObject =>
        typeof entry === 'object' && entry !== null && !Array.isArray(entry),
    )
    .map((entry, idx) => ({
      key: String(entry.key ?? `doc-${idx + 1}`),
      label: String(entry.label ?? 'Document verification'),
      completed: Boolean(entry.completed),
    }));
}

function mapMilestoneDto(
  milestone: PurchaseWithRelations['milestones'][number],
) {
  return {
    id: milestone.id,
    purchaseId: milestone.purchaseId,
    title: milestone.title,
    description: milestone.description ?? '',
    amount: Number(milestone.amount),
    dueDate: milestone.dueDate.toISOString().slice(0, 10),
    paidAt: milestone.paidAt ? milestone.paidAt.toISOString() : null,
    status: milestone.status,
    sortOrder: milestone.sortOrder,
  };
}

function mapPurchaseDto(purchase: PurchaseWithRelations) {
  const milestones = purchase.milestones.map(mapMilestoneDto);
  const totalAmount = Number(purchase.agreedAmount);
  const paidAmount = milestones
    .filter((m) => m.status === MilestoneStatus.COMPLETED)
    .reduce((sum, m) => sum + m.amount, 0);

  return {
    id: purchase.id,
    propertyId: purchase.propertyId,
    propertyTitle: purchase.property.title,
    propertyCity: purchase.property.location?.city ?? '',
    propertyLocality: purchase.property.location?.locality ?? '',
    buyerId: purchase.buyerId,
    buyerName: purchase.buyer.profile?.fullName ?? purchase.buyer.email,
    sellerId: purchase.sellerId,
    sellerName: purchase.seller.profile?.fullName ?? purchase.seller.email,
    agreedAmount: totalAmount,
    paidAmount,
    remainingAmount: Math.max(0, totalAmount - paidAmount),
    bookingStatus: purchase.bookingStatus,
    purchaseStatus: purchase.purchaseStatus,
    progressPercent: purchase.progressPercent,
    documentationChecklist: normalizeChecklist(purchase.documentationChecklist),
    milestones,
    purchasedAt: purchase.purchasedAt,
    updatedAt: purchase.updatedAt,
  };
}

export const purchasesService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async findPurchaseBuyerId(purchaseId: string): Promise<string | null> {
    const purchase = await prisma.propertyPurchase.findUnique({
      where: { id: purchaseId },
      select: { buyerId: true },
    });
    return purchase?.buyerId ?? null;
  },

  async listPurchases(buyerId: string) {
    const records = await prisma.propertyPurchase.findMany({
      where: { buyerId },
      include: PURCHASE_INCLUDE,
      orderBy: { purchasedAt: 'desc' },
    });

    const items = records.map(mapPurchaseDto);
    return {
      items,
      count: items.length,
    };
  },

  async getPurchaseById(
    purchaseId: string,
    requesterId: string,
    requesterRole: UserRole,
  ) {
    const purchase = await prisma.propertyPurchase.findUnique({
      where: { id: purchaseId },
      include: PURCHASE_INCLUDE,
    });

    if (!purchase) {
      throw ApiError.notFound('Purchase record not found');
    }

    if (requesterRole !== 'SUPER_ADMIN' && purchase.buyerId !== requesterId) {
      throw ApiError.forbidden('You do not have ownership access to this purchase');
    }

    return mapPurchaseDto(purchase);
  },

  async getPurchaseMilestones(
    purchaseId: string,
    requesterId: string,
    requesterRole: UserRole,
  ) {
    const purchase = await prisma.propertyPurchase.findUnique({
      where: { id: purchaseId },
      include: PURCHASE_INCLUDE,
    });

    if (!purchase) {
      throw ApiError.notFound('Purchase record not found');
    }

    if (requesterRole !== 'SUPER_ADMIN' && purchase.buyerId !== requesterId) {
      throw ApiError.forbidden('You do not have ownership access to this purchase');
    }

    const dto = mapPurchaseDto(purchase);
    return {
      purchaseId: dto.id,
      propertyTitle: dto.propertyTitle,
      agreedAmount: dto.agreedAmount,
      paidAmount: dto.paidAmount,
      remainingAmount: dto.remainingAmount,
      milestones: dto.milestones,
      completedCount: dto.milestones.filter((m) => m.status === MilestoneStatus.COMPLETED).length,
      totalCount: dto.milestones.length,
    };
  },
};
