import { EnquiryStatus, NotificationType, Prisma, type UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export interface CreateEnquiryInput {
  propertyId: string;
  subject: string;
  message: string;
}

export interface ListEnquiriesQuery {
  q?: string;
  status?: 'ALL' | EnquiryStatus;
}

export const ENQUIRY_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      price: true,
      listingType: true,
      location: { select: { city: true, locality: true } },
      images: { select: { url: true }, orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }], take: 1 },
    },
  },
  buyer: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
  recipient: {
    select: {
      id: true,
      email: true,
      role: true,
      profile: { select: { fullName: true } },
    },
  },
  responses: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      sender: {
        select: {
          id: true,
          email: true,
          role: true,
          profile: { select: { fullName: true } },
        },
      },
    },
  },
} satisfies Prisma.PropertyEnquiryInclude;

type EnquiryWithRelations = Prisma.PropertyEnquiryGetPayload<{
  include: typeof ENQUIRY_INCLUDE;
}>;

export function mapEnquiryDto(record: EnquiryWithRelations) {
  return {
    id: record.id,
    propertyId: record.propertyId,
    propertyTitle: record.property.title,
    propertyCity: record.property.location?.city ?? '',
    propertyImage: record.property.images?.[0]?.url ?? '/images/property-fallback.svg',
    buyerId: record.buyerId,
    buyerName: record.buyer.profile?.fullName ?? record.buyer.email,
    buyerEmail: record.buyer.email,
    recipientId: record.recipientId,
    recipientName: record.recipient.profile?.fullName ?? record.recipient.email,
    recipientRole: record.recipient.role === 'AGENT' ? 'AGENT' : 'SELLER',
    subject: record.subject,
    message: record.message,
    status: record.status,
    responses: record.responses.map((reply) => ({
      id: reply.id,
      senderId: reply.senderId,
      senderName: reply.sender.profile?.fullName ?? reply.sender.email,
      senderRole: reply.sender.role,
      message: reply.message,
      createdAt: reply.createdAt,
    })),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export const enquiriesService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async findEnquiryBuyerId(enquiryId: string): Promise<string | null> {
    const enquiry = await prisma.propertyEnquiry.findUnique({
      where: { id: enquiryId },
      select: { buyerId: true },
    });
    return enquiry?.buyerId ?? null;
  },

  async createEnquiry(
    buyerId: string,
    actorRole: UserRole,
    input: CreateEnquiryInput,
    requestId?: string,
  ) {
    const property = await prisma.property.findFirst({
      where: { id: input.propertyId, archivedAt: null },
      select: {
        id: true,
        title: true,
        ownerId: true,
        agentId: true,
      },
    });

    if (!property) {
      throw ApiError.notFound('Property not found');
    }

    // Route enquiry to assigned agent when present, otherwise to the property seller/owner
    const recipientId = property.agentId ?? property.ownerId;

    const created = await prisma.$transaction(async (tx) => {
      const enquiry = await tx.propertyEnquiry.create({
        data: {
          propertyId: property.id,
          buyerId,
          recipientId,
          subject: input.subject,
          message: input.message,
          status: EnquiryStatus.PENDING,
        },
        include: ENQUIRY_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: recipientId,
          title: 'New Property Enquiry',
          message: `${input.subject} (${property.title})`,
          type: NotificationType.INFO,
          link: '/seller/enquiries',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: buyerId,
          actorRole,
          action: 'BUYER_ENQUIRY_CREATED',
          entityType: 'PROPERTY_ENQUIRY',
          entityId: enquiry.id,
          requestId,
          metadata: { propertyId: property.id, recipientId },
        },
      });

      return enquiry;
    });

    return mapEnquiryDto(created);
  },

  async listEnquiries(buyerId: string, query: ListEnquiriesQuery) {
    const q = query.q?.trim();
    const statusFilter =
      query.status && query.status !== 'ALL' ? (query.status as EnquiryStatus) : undefined;

    const where: Prisma.PropertyEnquiryWhereInput = {
      buyerId,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(q
        ? {
            OR: [
              { subject: { contains: q, mode: 'insensitive' } },
              { message: { contains: q, mode: 'insensitive' } },
              { property: { is: { title: { contains: q, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };

    const items = await prisma.propertyEnquiry.findMany({
      where,
      include: ENQUIRY_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    return {
      items: items.map(mapEnquiryDto),
      count: items.length,
    };
  },

  async getEnquiryById(enquiryId: string, requesterId: string, requesterRole: UserRole) {
    const enquiry = await prisma.propertyEnquiry.findUnique({
      where: { id: enquiryId },
      include: ENQUIRY_INCLUDE,
    });

    if (!enquiry) {
      throw ApiError.notFound('Enquiry not found');
    }

    if (requesterRole !== 'SUPER_ADMIN' && enquiry.buyerId !== requesterId) {
      throw ApiError.forbidden('You do not have ownership access to this enquiry');
    }

    return mapEnquiryDto(enquiry);
  },
};
