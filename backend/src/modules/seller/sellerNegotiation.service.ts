import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { OFFER_INCLUDE, mapOfferDto } from '../buyer/offers.service.js';
import { VISIT_INCLUDE, mapVisitDto } from '../buyer/visits.service.js';
import { seller } from './sellerProperty.service.js';

const offersFor = (sellerId: string) => ({ sellerId, seller: seller(sellerId), property: { ownerId: sellerId } });
const visitsFor = (hostId: string) => ({ hostId, host: seller(hostId), property: { ownerId: hostId } });

export async function listOffers(sellerId: string) {
  const rows = await prisma.purchaseOffer.findMany({
    where: offersFor(sellerId), include: OFFER_INCLUDE, orderBy: { updatedAt: 'desc' },
  });
  return { items: rows.map(mapOfferDto), count: rows.length };
}

export async function listVisits(hostId: string) {
  const rows = await prisma.propertyVisit.findMany({
    where: visitsFor(hostId), include: VISIT_INCLUDE, orderBy: { scheduledDate: 'asc' },
  });
  return { items: rows.map(mapVisitDto), count: rows.length };
}

type OfferAction = { action: 'ACCEPT' | 'REJECT'; message?: string }
  | { action: 'COUNTER'; counterAmount: number; message: string };

export function respondOffer(sellerId: string, id: string, input: OfferAction) {
  return prisma.$transaction(async tx => {
    const where = { id, ...offersFor(sellerId) };
    const item = await tx.purchaseOffer.findFirst({ where, include: OFFER_INCLUDE });
    if (!item) throw ApiError.notFound('Offer not found');
    if (item.status !== 'SUBMITTED' && item.status !== 'UNDER_REVIEW') {
      throw ApiError.conflict('This offer is not awaiting a seller decision');
    }
    const status = ({ ACCEPT: 'ACCEPTED', REJECT: 'REJECTED', COUNTER: 'COUNTERED' } as const)[input.action];
    const amount = input.action === 'COUNTER' ? input.counterAmount : null;
    const action = { ACCEPT: 'Accepted purchase offer', REJECT: 'Rejected purchase offer', COUNTER: 'Sent counteroffer' }[input.action];
    const updated = await tx.purchaseOffer.update({
      where: { ...where, status: item.status, updatedAt: item.updatedAt },
      data: {
        status, counterAmount: amount,
        timeline: { create: {
          actorId: sellerId, actorName: (item.seller.profile?.fullName || item.seller.email).slice(0, 150),
          action, amount: amount ?? item.offerAmount, note: input.message || null,
        } },
      },
      include: OFFER_INCLUDE,
    });
    await tx.notification.create({ data: {
      userId: item.buyerId, title: action, message: item.property.title, link: '/buyer/offers',
    } });
    return mapOfferDto(updated);
  });
}

export type VisitAction = 'CONFIRM' | 'REJECT' | 'COMPLETE';

export async function respondVisit(hostId: string, id: string, action: VisitAction, requestId?: string) {
  try {
    return await prisma.$transaction(async tx => {
      const where = { id, ...visitsFor(hostId) };
      const item = await tx.propertyVisit.findFirst({ where, include: VISIT_INCLUDE });
      if (!item) throw ApiError.notFound('Visit not found');
      const moving = item.status === 'RESCHEDULED';
      if (action === 'COMPLETE' ? item.status !== 'CONFIRMED' : !moving && item.status !== 'REQUESTED') {
        throw ApiError.conflict('This visit is no longer eligible for that decision');
      }
      const date = item.requestedDate ?? item.scheduledDate;
      const slot = item.requestedSlot ?? item.timeSlot;
      if (action === 'CONFIRM' && date.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10)) {
        throw ApiError.badRequest('Cannot confirm a past visit');
      }
      if (moving && action === 'REJECT' && item.originalStatus !== 'CONFIRMED' && item.originalStatus !== 'REQUESTED') {
        throw ApiError.conflict('Original visit details are unavailable. The visit has been left unchanged.');
      }
      const status = action === 'CONFIRM' ? 'CONFIRMED' : action === 'COMPLETE' ? 'COMPLETED'
        : moving ? item.originalStatus! : 'CANCELLED';
      if (status === 'CONFIRMED') {
        const overlap = await tx.propertyVisit.findFirst({
          where: {
            id: { not: id }, scheduledDate: action === 'CONFIRM' ? date : item.scheduledDate,
            timeSlot: action === 'CONFIRM' ? slot : item.timeSlot,
            AND: [
              { OR: [{ hostId }, { buyerId: item.buyerId }, { propertyId: item.propertyId }] },
              { OR: [{ status: 'CONFIRMED' }, { status: 'RESCHEDULED', originalStatus: 'CONFIRMED' }] },
            ],
          }, select: { id: true },
        });
        if (overlap) throw ApiError.conflict('The host, buyer or property already has a confirmed visit in that slot');
      }
      const sellerDecision = moving
        ? (action === 'CONFIRM' ? 'RESCHEDULE_APPROVED' : 'RESCHEDULE_REJECTED')
        : action === 'REJECT' ? 'REJECTED' : status;
      const updated = await tx.propertyVisit.update({
        where: { ...where, status: item.status, updatedAt: item.updatedAt },
        data: {
          status, sellerDecision,
          ...(moving && action === 'CONFIRM' && item.requestedDate
            ? { scheduledDate: date, timeSlot: slot, notes: item.requestedNotes } : {}),
          requestedDate: null, requestedSlot: null, requestedNotes: null, originalStatus: null,
        },
        include: VISIT_INCLUDE,
      });
      await tx.notification.create({ data: {
        userId: item.buyerId, title: 'Visit ' + sellerDecision.toLowerCase().replaceAll('_', ' '),
        message: item.property.title, link: '/buyer/visits',
      } });
      await tx.auditLog.create({ data: {
        actorId: hostId, actorRole: 'SELLER', action: 'SELLER_VISIT_' + sellerDecision,
        entityType: 'PROPERTY_VISIT', entityId: id, requestId,
        metadata: { date: date.toISOString(), slot, previousStatus: item.status },
      } });
      return mapVisitDto(updated);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw ApiError.conflict('A visit was already confirmed in that slot');
    }
    throw error;
  }
}
