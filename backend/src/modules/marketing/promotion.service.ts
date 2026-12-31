import { AuditLog, Prisma, PropertyStatus, type UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const PROMOTION_ENTITY_TYPE = 'MARKETING_PROMOTION';
export const PROMOTION_RECORD_ACTION = 'MARKETING_PROMOTION_RECORD';

export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT';
export type EligibilityScope = 'ALL_PUBLISHED' | 'SPECIFIC_PROPERTIES';
export type PromotionStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'INACTIVE';

export interface CreatePromotionInput {
  title: string;
  description: string;
  promoCode?: string;
  discountType: DiscountType;
  discountValue: number;
  eligibilityScope: EligibilityScope;
  eligiblePropertyIds?: string[];
  minEligiblePrice?: number;
  startDate: string;
  endDate: string;
  isActive?: boolean;
}

export interface UpdatePromotionInput {
  title?: string;
  description?: string;
  promoCode?: string;
  discountType?: DiscountType;
  discountValue?: number;
  eligibilityScope?: EligibilityScope;
  eligiblePropertyIds?: string[];
  minEligiblePrice?: number;
  startDate?: string;
  endDate?: string;
}

export interface ListPromotionsQuery {
  status?: PromotionStatus;
  search?: string;
  includeExpired?: boolean;
}

interface PromotionMetadata {
  title: string;
  description: string;
  promoCode: string;
  discountType: DiscountType;
  discountValue: number;
  eligibilityScope: EligibilityScope;
  eligiblePropertyIds: string[];
  minEligiblePrice?: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

type PromotionLogWithActor = AuditLog & {
  actor?: {
    email: string;
    profile: { fullName: string | null } | null;
  } | null;
};

const ELIGIBLE_PROPERTY_SELECT = {
  id: true,
  title: true,
  price: true,
  status: true,
  archivedAt: true,
  location: {
    select: {
      city: true,
    },
  },
} satisfies Prisma.PropertySelect;

function getTodayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseIsoDateStrict(dateStr: string, label: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw ApiError.badRequest(`${label} must be in YYYY-MM-DD format`);
  }
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dateStr
  ) {
    throw ApiError.badRequest(`${label} is not a valid calendar date`);
  }
  return dateStr;
}

export function computePromotionStatus(
  startDate: string,
  endDate: string,
  isActive: boolean,
  todayUtc = getTodayUtc(),
): PromotionStatus {
  if (endDate < todayUtc) {
    return 'EXPIRED';
  }
  if (!isActive) {
    return 'INACTIVE';
  }
  if (startDate > todayUtc) {
    return 'SCHEDULED';
  }
  return 'ACTIVE';
}

function generateDefaultPromoCode(title: string): string {
  const letters = title
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return `${letters || 'ESTATE'}${Math.floor(10 + Math.random() * 89)}`;
}

function parsePromotionMetadata(log: Pick<AuditLog, 'metadata'>): PromotionMetadata | null {
  if (!log.metadata || typeof log.metadata !== 'object' || Array.isArray(log.metadata)) {
    return null;
  }
  const m = log.metadata as Record<string, unknown>;
  const title = typeof m.title === 'string' ? m.title.trim() : '';
  const description = typeof m.description === 'string' ? m.description.trim() : '';
  const promoCode = typeof m.promoCode === 'string' ? m.promoCode.trim() : '';
  const discountType =
    m.discountType === 'PERCENTAGE' || m.discountType === 'FIXED_AMOUNT'
      ? m.discountType
      : null;
  const discountValue =
    typeof m.discountValue === 'number' && Number.isFinite(m.discountValue)
      ? m.discountValue
      : null;
  const eligibilityScope =
    m.eligibilityScope === 'ALL_PUBLISHED' || m.eligibilityScope === 'SPECIFIC_PROPERTIES'
      ? m.eligibilityScope
      : 'ALL_PUBLISHED';
  const eligiblePropertyIds = Array.isArray(m.eligiblePropertyIds)
    ? m.eligiblePropertyIds.filter((id): id is string => typeof id === 'string')
    : [];
  const minEligiblePrice =
    typeof m.minEligiblePrice === 'number' && Number.isFinite(m.minEligiblePrice)
      ? m.minEligiblePrice
      : undefined;
  const startDate = typeof m.startDate === 'string' ? m.startDate.trim() : '';
  const endDate = typeof m.endDate === 'string' ? m.endDate.trim() : '';
  const isActive = typeof m.isActive === 'boolean' ? m.isActive : true;

  if (!title || !description || !discountType || discountValue === null || !startDate || !endDate) {
    return null;
  }

  return {
    title,
    description,
    promoCode: promoCode || generateDefaultPromoCode(title),
    discountType,
    discountValue,
    eligibilityScope,
    eligiblePropertyIds,
    minEligiblePrice,
    startDate,
    endDate,
    isActive,
  };
}

function mapPromotionDto(
  log: PromotionLogWithActor,
  meta: PromotionMetadata,
  propertySummaryMap: Map<string, { id: string; title: string; city: string; price: number }>,
  todayUtc = getTodayUtc(),
) {
  const eligibleProperties = meta.eligiblePropertyIds
    .map((id) => propertySummaryMap.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const status = computePromotionStatus(
    meta.startDate,
    meta.endDate,
    meta.isActive,
    todayUtc,
  );

  return {
    id: log.id,
    title: meta.title,
    description: meta.description,
    promoCode: meta.promoCode,
    discountType: meta.discountType,
    discountValue: meta.discountValue,
    eligibilityScope: meta.eligibilityScope,
    eligiblePropertyIds: meta.eligiblePropertyIds,
    eligibleProperties,
    minEligiblePrice: meta.minEligiblePrice ?? null,
    startDate: meta.startDate,
    endDate: meta.endDate,
    isActive: meta.isActive,
    status,
    managedBy: log.actor?.profile?.fullName ?? log.actor?.email ?? 'Marketing Manager',
    createdAt: log.createdAt.toISOString(),
  };
}

async function validateDiscountAndEligibility(
  meta: Pick<
    PromotionMetadata,
    | 'discountType'
    | 'discountValue'
    | 'eligibilityScope'
    | 'eligiblePropertyIds'
    | 'minEligiblePrice'
  >,
) {
  if (meta.discountValue <= 0) {
    throw ApiError.badRequest('Discount value must be greater than zero');
  }

  if (meta.discountType === 'PERCENTAGE' && meta.discountValue > 100) {
    throw ApiError.badRequest('Percentage discount cannot exceed 100% of eligible amount');
  }

  if (meta.eligibilityScope === 'SPECIFIC_PROPERTIES') {
    if (meta.eligiblePropertyIds.length === 0) {
      throw ApiError.badRequest(
        'Select at least one published property for targeted promotion eligibility',
      );
    }

    const properties = await prisma.property.findMany({
      where: {
        id: { in: meta.eligiblePropertyIds },
        status: PropertyStatus.PUBLISHED,
        archivedAt: null,
      },
      select: ELIGIBLE_PROPERTY_SELECT,
    });

    if (properties.length !== meta.eligiblePropertyIds.length) {
      throw ApiError.badRequest(
        'One or more selected properties are missing, archived, or not published',
      );
    }

    const lowestPropertyPrice = Math.min(...properties.map((p) => Number(p.price)));
    if (meta.discountType === 'FIXED_AMOUNT' && meta.discountValue > lowestPropertyPrice) {
      throw ApiError.badRequest(
        `Fixed discount (INR ${meta.discountValue}) cannot exceed the lowest eligible property price (INR ${lowestPropertyPrice})`,
      );
    }

    if (meta.minEligiblePrice !== undefined && meta.discountType === 'FIXED_AMOUNT' && meta.discountValue > meta.minEligiblePrice) {
      throw ApiError.badRequest(
        'Fixed discount cannot exceed the minimum eligible amount threshold',
      );
    }

    return properties;
  }

  if (
    meta.discountType === 'FIXED_AMOUNT' &&
    meta.minEligiblePrice !== undefined &&
    meta.discountValue > meta.minEligiblePrice
  ) {
    throw ApiError.badRequest(
      'Fixed discount cannot exceed the minimum eligible amount',
    );
  }

  if (meta.discountType === 'FIXED_AMOUNT') {
    const lowestPublished = await prisma.property.findFirst({
      where: {
        status: PropertyStatus.PUBLISHED,
        archivedAt: null,
      },
      orderBy: { price: 'asc' },
      select: { price: true },
    });

    if (lowestPublished && meta.discountValue > Number(lowestPublished.price)) {
      throw ApiError.badRequest(
        `Fixed discount cannot exceed the lowest published eligible property price (INR ${Number(lowestPublished.price)})`,
      );
    }
  }

  return [];
}

const STATUS_SORT_ORDER: Record<PromotionStatus, number> = {
  ACTIVE: 0,
  SCHEDULED: 1,
  INACTIVE: 2,
  EXPIRED: 3,
};

export const promotionService = {
  async listPromotions(query: ListPromotionsQuery = {}) {
    const todayUtc = getTodayUtc();

    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: PROMOTION_ENTITY_TYPE,
        action: PROMOTION_RECORD_ACTION,
      },
      include: {
        actor: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    const parsed: Array<{ log: PromotionLogWithActor; meta: PromotionMetadata }> = [];
    for (const log of logs) {
      const meta = parsePromotionMetadata(log);
      if (meta) {
        parsed.push({ log, meta });
      }
    }

    const allPropertyIds = [
      ...new Set(parsed.flatMap((entry) => entry.meta.eligiblePropertyIds)),
    ];

    const properties =
      allPropertyIds.length > 0
        ? await prisma.property.findMany({
            where: { id: { in: allPropertyIds } },
            select: ELIGIBLE_PROPERTY_SELECT,
          })
        : [];

    const propertySummaryMap = new Map(
      properties.map((p) => [
        p.id,
        {
          id: p.id,
          title: p.title,
          city: p.location.city,
          price: Number(p.price),
        },
      ]),
    );

    const allDtos = parsed.map(({ log, meta }) =>
      mapPromotionDto(log, meta, propertySummaryMap, todayUtc),
    );

    const activeCount = allDtos.filter((i) => i.status === 'ACTIVE').length;
    const scheduledCount = allDtos.filter((i) => i.status === 'SCHEDULED').length;
    const inactiveCount = allDtos.filter((i) => i.status === 'INACTIVE').length;
    const expiredCount = allDtos.filter((i) => i.status === 'EXPIRED').length;

    const includeExpired = query.includeExpired === true || query.status === 'EXPIRED';
    const searchTerm = query.search?.trim().toLowerCase() ?? '';

    const filtered = allDtos
      .filter((item) => {
        if (!includeExpired && item.status === 'EXPIRED') {
          return false;
        }
        if (query.status && item.status !== query.status) {
          return false;
        }
        if (searchTerm) {
          const propNames = item.eligibleProperties.map((p) => `${p.title} ${p.city}`).join(' ');
          const haystack = `${item.title} ${item.description} ${item.promoCode} ${propNames}`.toLowerCase();
          if (!haystack.includes(searchTerm)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const statusDiff = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
        if (statusDiff !== 0) return statusDiff;
        return a.startDate.localeCompare(b.startDate);
      });

    return {
      items: filtered,
      count: filtered.length,
      summary: {
        activeCount,
        scheduledCount,
        inactiveCount,
        expiredCount,
        totalNonExpired: activeCount + scheduledCount + inactiveCount,
      },
    };
  },

  async createPromotion(
    actorId: string,
    actorRole: UserRole,
    input: CreatePromotionInput,
  ) {
    const todayUtc = getTodayUtc();
    const startDate = parseIsoDateStrict(input.startDate, 'Start date');
    const endDate = parseIsoDateStrict(input.endDate, 'Expiry date');

    if (endDate < startDate) {
      throw ApiError.badRequest('Promotion expiry date must be on or after the start date');
    }
    if (endDate < todayUtc) {
      throw ApiError.badRequest('Promotion expiry date cannot be in the past');
    }

    const promoCode =
      input.promoCode?.trim().toUpperCase() || generateDefaultPromoCode(input.title);
    const eligiblePropertyIds =
      input.eligibilityScope === 'SPECIFIC_PROPERTIES'
        ? [...new Set(input.eligiblePropertyIds ?? [])]
        : [];

    const metadata: PromotionMetadata = {
      title: input.title.trim(),
      description: input.description.trim(),
      promoCode,
      discountType: input.discountType,
      discountValue: Number(input.discountValue),
      eligibilityScope: input.eligibilityScope,
      eligiblePropertyIds,
      ...(input.minEligiblePrice !== undefined
        ? { minEligiblePrice: Number(input.minEligiblePrice) }
        : {}),
      startDate,
      endDate,
      isActive: input.isActive ?? true,
    };

    const properties = await validateDiscountAndEligibility(metadata);
    const propertySummaryMap = new Map(
      properties.map((p) => [
        p.id,
        { id: p.id, title: p.title, city: p.location.city, price: Number(p.price) },
      ]),
    );

    const createdLog = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: PROMOTION_RECORD_ACTION,
        entityType: PROMOTION_ENTITY_TYPE,
        entityId: promoCode,
        metadata: metadata as unknown as Prisma.InputJsonValue,
      },
      include: {
        actor: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
    });

    return mapPromotionDto(createdLog, metadata, propertySummaryMap, todayUtc);
  },

  async updatePromotion(
    id: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdatePromotionInput,
  ) {
    const todayUtc = getTodayUtc();

    const existing = await prisma.auditLog.findUnique({
      where: { id },
      include: {
        actor: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
    });

    if (
      !existing ||
      existing.entityType !== PROMOTION_ENTITY_TYPE ||
      existing.action !== PROMOTION_RECORD_ACTION
    ) {
      throw ApiError.notFound('Promotional offer not found');
    }

    const current = parsePromotionMetadata(existing);
    if (!current) {
      throw ApiError.notFound('Promotional offer record is invalid');
    }

    const nextStartDate = input.startDate
      ? parseIsoDateStrict(input.startDate, 'Start date')
      : current.startDate;
    const nextEndDate = input.endDate
      ? parseIsoDateStrict(input.endDate, 'Expiry date')
      : current.endDate;

    if (nextEndDate < nextStartDate) {
      throw ApiError.badRequest('Promotion expiry date must be on or after the start date');
    }
    if ((input.startDate || input.endDate) && nextEndDate < todayUtc) {
      throw ApiError.badRequest('Promotion expiry date cannot be in the past');
    }

    const nextEligibilityScope = input.eligibilityScope ?? current.eligibilityScope;
    const nextEligiblePropertyIds =
      nextEligibilityScope === 'SPECIFIC_PROPERTIES'
        ? [...new Set(input.eligiblePropertyIds ?? current.eligiblePropertyIds)]
        : [];

    const updatedMeta: PromotionMetadata = {
      title: input.title?.trim() ?? current.title,
      description: input.description?.trim() ?? current.description,
      promoCode: input.promoCode?.trim().toUpperCase() || current.promoCode,
      discountType: input.discountType ?? current.discountType,
      discountValue: input.discountValue ?? current.discountValue,
      eligibilityScope: nextEligibilityScope,
      eligiblePropertyIds: nextEligiblePropertyIds,
      minEligiblePrice:
        input.minEligiblePrice !== undefined
          ? input.minEligiblePrice
          : current.minEligiblePrice,
      startDate: nextStartDate,
      endDate: nextEndDate,
      isActive: current.isActive,
    };

    const properties = await validateDiscountAndEligibility(updatedMeta);
    const propertySummaryMap = new Map(
      properties.map((p) => [
        p.id,
        { id: p.id, title: p.title, city: p.location.city, price: Number(p.price) },
      ]),
    );

    const updatedLog = await prisma.auditLog.update({
      where: { id },
      data: {
        actorId,
        actorRole,
        entityId: updatedMeta.promoCode,
        metadata: updatedMeta as unknown as Prisma.InputJsonValue,
      },
      include: {
        actor: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
    });

    return mapPromotionDto(updatedLog, updatedMeta, propertySummaryMap, todayUtc);
  },

  async updatePromotionStatus(
    id: string,
    actorId: string,
    actorRole: UserRole,
    isActive: boolean,
  ) {
    const todayUtc = getTodayUtc();

    const existing = await prisma.auditLog.findUnique({
      where: { id },
      include: {
        actor: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
    });

    if (
      !existing ||
      existing.entityType !== PROMOTION_ENTITY_TYPE ||
      existing.action !== PROMOTION_RECORD_ACTION
    ) {
      throw ApiError.notFound('Promotional offer not found');
    }

    const current = parsePromotionMetadata(existing);
    if (!current) {
      throw ApiError.notFound('Promotional offer record is invalid');
    }

    if (isActive && current.endDate < todayUtc) {
      throw ApiError.badRequest(
        'Cannot activate an expired promotion without extending its expiry date',
      );
    }

    const updatedMeta: PromotionMetadata = {
      ...current,
      isActive,
    };

    const properties =
      updatedMeta.eligiblePropertyIds.length > 0
        ? await prisma.property.findMany({
            where: { id: { in: updatedMeta.eligiblePropertyIds } },
            select: ELIGIBLE_PROPERTY_SELECT,
          })
        : [];

    const propertySummaryMap = new Map(
      properties.map((p) => [
        p.id,
        { id: p.id, title: p.title, city: p.location.city, price: Number(p.price) },
      ]),
    );

    const updatedLog = await prisma.auditLog.update({
      where: { id },
      data: {
        actorId,
        actorRole,
        metadata: updatedMeta as unknown as Prisma.InputJsonValue,
      },
      include: {
        actor: {
          select: {
            email: true,
            profile: { select: { fullName: true } },
          },
        },
      },
    });

    return mapPromotionDto(updatedLog, updatedMeta, propertySummaryMap, todayUtc);
  },
};
