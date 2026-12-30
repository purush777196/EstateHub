import {
  NotificationType,
  OfferStatus,
  Prisma,
  PropertyListingType,
  type UserRole,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

const ACTIVE_OFFER_STATUSES: OfferStatus[] = [
  OfferStatus.SUBMITTED,
  OfferStatus.UNDER_REVIEW,
  OfferStatus.COUNTERED,
];

export interface CreateOfferInput {
  propertyId: string;
  offerAmount: number;
  message?: string;
}

export interface RespondToCounterInput {
  action: 'ACCEPT' | 'REJECT' | 'COUNTER';
  counterAmount?: number;
  message?: string;
}

export const OFFER_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      price: true,
      listingType: true,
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
      role: true,
      profile: { select: { fullName: true } },
    },
  },
  timeline: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.PurchaseOfferInclude;

type OfferWithRelations = Prisma.PurchaseOfferGetPayload<{
  include: typeof OFFER_INCLUDE;
}>;

export function mapOfferDto(offer: OfferWithRelations) {
  return {
    id: offer.id,
    propertyId: offer.propertyId,
    propertyTitle: offer.property.title,
    propertyCity: offer.property.location?.city ?? '',
    askingPrice: Number(offer.askingPrice),
    offerAmount: Number(offer.offerAmount),
    counterAmount: offer.counterAmount ? Number(offer.counterAmount) : undefined,
    buyerId: offer.buyerId,
    buyerName: offer.buyer.profile?.fullName ?? offer.buyer.email,
    sellerId: offer.sellerId,
    sellerName: offer.seller.profile?.fullName ?? offer.seller.email,
    status: offer.status,
    message: offer.message ?? '',
    timeline: offer.timeline.map((evt) => ({
      id: evt.id,
      date: evt.createdAt.toISOString(),
      actor: evt.actorName,
      action: evt.action,
      amount: evt.amount ? Number(evt.amount) : undefined,
      note: evt.note ?? undefined,
    })),
    createdAt: offer.createdAt,
    updatedAt: offer.updatedAt,
  };
}

export const offersService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async findOfferBuyerId(offerId: string): Promise<string | null> {
    const offer = await prisma.purchaseOffer.findUnique({
      where: { id: offerId },
      select: { buyerId: true },
    });
    return offer?.buyerId ?? null;
  },

  async createOffer(
    buyerId: string,
    actorRole: UserRole,
    input: CreateOfferInput,
    requestId?: string,
  ) {
    const property = await prisma.property.findFirst({
      where: { id: input.propertyId, archivedAt: null },
      select: {
        id: true,
        title: true,
        price: true,
        listingType: true,
        ownerId: true,
        agentId: true,
      },
    });

    if (!property) {
      throw ApiError.notFound('Property not found');
    }

    if (property.listingType !== PropertyListingType.SALE) {
      throw ApiError.badRequest('Purchase offers can only be submitted on sale properties');
    }

    const duplicate = await prisma.purchaseOffer.findFirst({
      where: {
        propertyId: property.id,
        buyerId,
        status: { in: ACTIVE_OFFER_STATUSES },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw ApiError.conflict('You already have an active offer for this property');
    }

    const buyer = await prisma.user.findUnique({
      where: { id: buyerId },
      select: { email: true, profile: { select: { fullName: true } } },
    });
    const buyerName = buyer?.profile?.fullName ?? buyer?.email ?? 'Buyer';
    const sellerId = property.agentId ?? property.ownerId;

    const created = await prisma.$transaction(async (tx) => {
      const offer = await tx.purchaseOffer.create({
        data: {
          propertyId: property.id,
          buyerId,
          sellerId,
          askingPrice: property.price,
          offerAmount: input.offerAmount,
          status: OfferStatus.SUBMITTED,
          message: input.message?.trim() || null,
          timeline: {
            create: {
              actorId: buyerId,
              actorName: buyerName,
              action: `Submitted purchase offer of Rs. ${input.offerAmount.toLocaleString('en-IN')}`,
              amount: input.offerAmount,
              note: input.message?.trim() || null,
            },
          },
        },
        include: OFFER_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: sellerId,
          title: 'New Purchase Offer',
          message: `${buyerName} submitted an offer on ${property.title}.`,
          type: NotificationType.INFO,
          link: '/seller/offers',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: buyerId,
          actorRole,
          action: 'BUYER_OFFER_SUBMITTED',
          entityType: 'PURCHASE_OFFER',
          entityId: offer.id,
          requestId,
        },
      });

      return offer;
    });

    return mapOfferDto(created);
  },

  async listOffers(buyerId: string) {
    const offers = await prisma.purchaseOffer.findMany({
      where: { buyerId },
      include: OFFER_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    const items = offers.map(mapOfferDto);
    return {
      items,
      count: items.length,
    };
  },

  async getOfferById(offerId: string, requesterId: string, requesterRole: UserRole) {
    const offer = await prisma.purchaseOffer.findUnique({
      where: { id: offerId },
      include: OFFER_INCLUDE,
    });

    if (!offer) {
      throw ApiError.notFound('Purchase offer not found');
    }

    if (requesterRole !== 'SUPER_ADMIN' && offer.buyerId !== requesterId) {
      throw ApiError.forbidden('You do not have ownership access to this offer');
    }

    return mapOfferDto(offer);
  },

  async withdrawOffer(
    offerId: string,
    buyerId: string,
    actorRole: UserRole,
    reason?: string,
    requestId?: string,
  ) {
    const existing = await prisma.purchaseOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        buyerId: true,
        sellerId: true,
        status: true,
        property: { select: { title: true } },
        buyer: { select: { email: true, profile: { select: { fullName: true } } } },
      },
    });

    if (!existing) {
      throw ApiError.notFound('Purchase offer not found');
    }

    if (actorRole !== 'SUPER_ADMIN' && existing.buyerId !== buyerId) {
      throw ApiError.forbidden('You do not have ownership access to this offer');
    }

    if (!ACTIVE_OFFER_STATUSES.includes(existing.status)) {
      throw ApiError.badRequest(
        `Cannot withdraw an offer with status ${existing.status}`,
      );
    }

    const buyerName = existing.buyer.profile?.fullName ?? existing.buyer.email;

    const updated = await prisma.$transaction(async (tx) => {
      const offer = await tx.purchaseOffer.update({
        where: { id: offerId, status: existing.status },
        data: {
          status: OfferStatus.WITHDRAWN,
          timeline: {
            create: {
              actorId: buyerId,
              actorName: buyerName,
              action: 'Withdrew purchase offer',
              note: reason?.trim() || null,
            },
          },
        },
        include: OFFER_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: existing.sellerId,
          title: 'Offer Withdrawn',
          message: `${buyerName} withdrew their offer for ${existing.property.title}.`,
          type: NotificationType.WARNING,
          link: '/seller/offers',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: buyerId,
          actorRole,
          action: 'BUYER_OFFER_WITHDRAWN',
          entityType: 'PURCHASE_OFFER',
          entityId: offerId,
          requestId,
        },
      });

      return offer;
    });

    return mapOfferDto(updated);
  },

  async respondToCounteroffer(
    offerId: string,
    buyerId: string,
    actorRole: UserRole,
    input: RespondToCounterInput,
    requestId?: string,
  ) {
    const existing = await prisma.purchaseOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        buyerId: true,
        sellerId: true,
        status: true,
        offerAmount: true,
        counterAmount: true,
        property: { select: { title: true } },
        buyer: { select: { email: true, profile: { select: { fullName: true } } } },
      },
    });

    if (!existing) {
      throw ApiError.notFound('Purchase offer not found');
    }

    if (actorRole !== 'SUPER_ADMIN' && existing.buyerId !== buyerId) {
      throw ApiError.forbidden('You do not have ownership access to this offer');
    }

    if (existing.status !== OfferStatus.COUNTERED) {
      throw ApiError.badRequest(
        `Cannot respond to counteroffer when status is ${existing.status}`,
      );
    }

    const buyerName = existing.buyer.profile?.fullName ?? existing.buyer.email;
    let nextStatus: OfferStatus;
    let nextOfferAmount = existing.offerAmount;
    let actionLabel: string;
    let eventAmount: number | undefined;

    if (input.action === 'ACCEPT') {
      nextStatus = OfferStatus.ACCEPTED;
      nextOfferAmount = existing.counterAmount ?? existing.offerAmount;
      eventAmount = Number(nextOfferAmount);
      actionLabel = `Accepted counteroffer of Rs. ${eventAmount.toLocaleString('en-IN')}`;
    } else if (input.action === 'REJECT') {
      nextStatus = OfferStatus.REJECTED;
      actionLabel = 'Declined seller counteroffer';
    } else {
      nextStatus = OfferStatus.UNDER_REVIEW;
      nextOfferAmount = new Prisma.Decimal(input.counterAmount!);
      eventAmount = input.counterAmount!;
      actionLabel = `Submitted revised counteroffer of Rs. ${eventAmount.toLocaleString('en-IN')}`;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const offer = await tx.purchaseOffer.update({
        where: { id: offerId, status: OfferStatus.COUNTERED, counterAmount: existing.counterAmount },
        data: {
          status: nextStatus,
          counterAmount: null,
          offerAmount: nextOfferAmount,
          timeline: {
            create: {
              actorId: buyerId,
              actorName: buyerName,
              action: actionLabel,
              amount: eventAmount ?? null,
              note: input.message?.trim() || null,
            },
          },
        },
        include: OFFER_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: existing.sellerId,
          title: `Counteroffer ${nextStatus}`,
          message: `${buyerName}: ${actionLabel} on ${existing.property.title}.`,
          type: nextStatus === OfferStatus.REJECTED ? NotificationType.WARNING : NotificationType.SUCCESS,
          link: '/seller/offers',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: buyerId,
          actorRole,
          action: `BUYER_COUNTEROFFER_${input.action}`,
          entityType: 'PURCHASE_OFFER',
          entityId: offerId,
          requestId,
        },
      });

      return offer;
    });

    return mapOfferDto(updated);
  },
};
