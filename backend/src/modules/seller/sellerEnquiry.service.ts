import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';
import { ENQUIRY_INCLUDE, mapEnquiryDto, type ListEnquiriesQuery } from '../buyer/enquiries.service.js';

const owned = (sellerId: string) => ({
  recipientId: sellerId,
  recipient: { role: 'SELLER', status: 'ACTIVE', archivedAt: null },
  property: { ownerId: sellerId },
} as const);

export async function listSellerEnquiries(sellerId: string, { q, status }: ListEnquiriesQuery) {
  const scope = owned(sellerId);
  const contains = { contains: q, mode: 'insensitive' as const };
  const where: Prisma.PropertyEnquiryWhereInput = {
    ...scope,
    ...(status && status !== 'ALL' ? { status } : {}),
    ...(q ? { OR: [
      { subject: contains }, { message: contains }, { property: { title: contains } },
      { buyer: { email: contains } }, { buyer: { profile: { fullName: contains } } },
      { responses: { some: { message: contains } } },
    ] } : {}),
  };
  const [rows, unansweredCount] = await Promise.all([
    prisma.propertyEnquiry.findMany({ where, include: ENQUIRY_INCLUDE, orderBy: { updatedAt: 'desc' } }),
    prisma.propertyEnquiry.count({ where: { ...scope, status: 'PENDING' } }),
  ]);
  return { items: rows.map(mapEnquiryDto), count: rows.length, unansweredCount };
}

export async function getSellerEnquiry(sellerId: string, id: string, db: Prisma.TransactionClient = prisma) {
  const record = await db.propertyEnquiry.findFirst({
    where: { id, ...owned(sellerId) }, include: ENQUIRY_INCLUDE,
  });
  if (!record) throw ApiError.notFound('Enquiry not found');
  return mapEnquiryDto(record);
}

type Action = { kind: 'reply'; message: string } | { kind: 'close' };

export function updateSellerEnquiry(sellerId: string, id: string, action: Action, requestId?: string) {
  return prisma.$transaction(async tx => {
    // Updating the open row first serializes replies against a concurrent close.
    const where = { id, ...owned(sellerId) };
    const updated = await tx.propertyEnquiry.updateMany({
      where: { ...where, status: { not: 'CLOSED' } },
      data: { status: action.kind === 'reply' ? 'RESPONDED' : 'CLOSED' },
    });
    if (!updated.count) {
      const existing = await tx.propertyEnquiry.findFirst({ where, select: { id: true } });
      if (!existing) throw ApiError.notFound('Enquiry not found');
      throw ApiError.conflict('This enquiry is already closed');
    }
    if (action.kind === 'reply') {
      await tx.enquiryResponse.create({
        data: { enquiryId: id, senderId: sellerId, message: action.message },
      });
    }
    const enquiry = await getSellerEnquiry(sellerId, id, tx);
    await tx.notification.create({
      data: {
        userId: enquiry.buyerId, link: '/buyer/enquiries', type: 'INFO',
        title: action.kind === 'reply' ? 'Enquiry response received' : 'Enquiry closed',
        message: enquiry.propertyTitle,
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: sellerId, actorRole: 'SELLER', requestId,
        entityType: 'PROPERTY_ENQUIRY', entityId: id,
        action: action.kind === 'reply' ? 'SELLER_ENQUIRY_REPLIED' : 'SELLER_ENQUIRY_CLOSED',
      },
    });
    return enquiry;
  });
}
