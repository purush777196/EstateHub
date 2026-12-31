import { AuditLog, Prisma, PropertyStatus, type UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const FEATURED_ENTITY_TYPE = 'FEATURED_PROPERTY_SLOT';
export const FEATURED_ACTIVE_ACTION = 'FEATURED_PROPERTY_SLOT';
export const FEATURED_REMOVED_ACTION = 'FEATURED_PROPERTY_REMOVED';

export type FeaturedSlotStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED';

export interface CreateFeaturedPropertyInput {
  propertyId: string;
  startDate: string;
  endDate: string;
  priority: number;
  note?: string;
}

export interface UpdateFeaturedPropertyInput {
  startDate?: string;
  endDate?: string;
  priority?: number;
  note?: string;
}

export interface ListFeaturedPropertiesQuery {
  status?: FeaturedSlotStatus;
  search?: string;
  includeExpired?: boolean;
}

const PROPERTY_FEATURED_SELECT = {
  id: true,
  title: true,
  slug: true,
  category: true,
  listingType: true,
  status: true,
  price: true,
  isFeatured: true,
  archivedAt: true,
  location: {
    select: {
      city: true,
      locality: true,
      state: true,
    },
  },
  images: {
    select: {
      url: true,
      isCover: true,
    },
    orderBy: [{ isCover: 'desc' as const }, { sortOrder: 'asc' as const }],
    take: 1,
  },
} satisfies Prisma.PropertySelect;

type FeaturedPropertyRecord = Prisma.PropertyGetPayload<{
  select: typeof PROPERTY_FEATURED_SELECT;
}>;

type SlotLogWithActor = AuditLog & {
  actor?: {
    email: string;
    profile: { fullName: string | null } | null;
  } | null;
};

interface SlotMetadata {
  propertyId: string;
  startDate: string;
  endDate: string;
  priority: number;
  note?: string;
}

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

export function computeFeaturedStatus(
  startDate: string,
  endDate: string,
  todayUtc = getTodayUtc(),
): FeaturedSlotStatus {
  if (endDate < todayUtc) {
    return 'EXPIRED';
  }
  if (startDate > todayUtc) {
    return 'SCHEDULED';
  }
  return 'ACTIVE';
}

function hasDateOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA <= endB && startB <= endA;
}

function parseSlotMetadata(
  log: Pick<AuditLog, 'entityId' | 'metadata'>,
): SlotMetadata | null {
  if (!log.metadata || typeof log.metadata !== 'object' || Array.isArray(log.metadata)) {
    return null;
  }
  const meta = log.metadata as Record<string, unknown>;
  const propertyId =
    typeof meta.propertyId === 'string' && meta.propertyId.trim()
      ? meta.propertyId.trim()
      : log.entityId;
  const startDate =
    typeof meta.startDate === 'string' ? meta.startDate.trim() : '';
  const endDate = typeof meta.endDate === 'string' ? meta.endDate.trim() : '';
  const priority =
    typeof meta.priority === 'number' && Number.isFinite(meta.priority)
      ? Math.trunc(meta.priority)
      : 10;
  const note =
    typeof meta.note === 'string' && meta.note.trim()
      ? meta.note.trim()
      : undefined;

  if (!propertyId || !startDate || !endDate) {
    return null;
  }

  return {
    propertyId,
    startDate,
    endDate,
    priority,
    note,
  };
}

function isPropertyEligible(property: {
  status: PropertyStatus;
  archivedAt: Date | null;
}): boolean {
  return (
    property.status === PropertyStatus.PUBLISHED &&
    property.archivedAt === null
  );
}

function mapFeaturedPropertyDto(
  log: SlotLogWithActor,
  meta: SlotMetadata,
  property: FeaturedPropertyRecord,
  todayUtc = getTodayUtc(),
) {
  return {
    id: log.id,
    propertyId: property.id,
    title: property.title,
    slug: property.slug,
    category: property.category,
    listingType: property.listingType,
    propertyStatus: property.status,
    price: Number(property.price),
    city: property.location.city,
    locality: property.location.locality,
    state: property.location.state,
    imageUrl: property.images[0]?.url ?? null,
    startDate: meta.startDate,
    endDate: meta.endDate,
    priority: meta.priority,
    note: meta.note ?? null,
    status: computeFeaturedStatus(meta.startDate, meta.endDate, todayUtc),
    managedBy: log.actor?.profile?.fullName ?? log.actor?.email ?? 'Marketing Manager',
    createdAt: log.createdAt.toISOString(),
  };
}

async function syncPropertyFeaturedFlag(
  tx: Prisma.TransactionClient,
  propertyId: string,
  todayUtc: string,
): Promise<boolean> {
  const slots = await tx.auditLog.findMany({
    where: {
      entityType: FEATURED_ENTITY_TYPE,
      action: FEATURED_ACTIVE_ACTION,
      entityId: propertyId,
    },
    select: {
      id: true,
      entityId: true,
      metadata: true,
    },
  });

  const hasActiveSlot = slots.some((slot) => {
    const meta = parseSlotMetadata(slot);
    if (!meta) return false;
    return computeFeaturedStatus(meta.startDate, meta.endDate, todayUtc) === 'ACTIVE';
  });

  await tx.property.update({
    where: { id: propertyId },
    data: { isFeatured: hasActiveSlot },
  });

  return hasActiveSlot;
}

const STATUS_SORT_ORDER: Record<FeaturedSlotStatus, number> = {
  ACTIVE: 0,
  SCHEDULED: 1,
  EXPIRED: 2,
};

export const featuredPropertyService = {
  async listFeaturedProperties(query: ListFeaturedPropertiesQuery = {}) {
    const todayUtc = getTodayUtc();

    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: FEATURED_ENTITY_TYPE,
        action: FEATURED_ACTIVE_ACTION,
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

    const parsedLogs: Array<{ log: SlotLogWithActor; meta: SlotMetadata }> = [];
    for (const log of logs) {
      const meta = parseSlotMetadata(log);
      if (meta) {
        parsedLogs.push({ log, meta });
      }
    }

    const propertyIds = [...new Set(parsedLogs.map((entry) => entry.meta.propertyId))];
    const properties =
      propertyIds.length > 0
        ? await prisma.property.findMany({
            where: { id: { in: propertyIds } },
            select: PROPERTY_FEATURED_SELECT,
          })
        : [];

    const propertyMap = new Map(properties.map((p) => [p.id, p]));
    const includeExpired = query.includeExpired === true || query.status === 'EXPIRED';
    const searchTerm = query.search?.trim().toLowerCase();

    const allDtos = parsedLogs
      .map(({ log, meta }) => {
        const property = propertyMap.get(meta.propertyId);
        if (!property) return null;
        if (!isPropertyEligible(property) && !includeExpired) return null;
        return mapFeaturedPropertyDto(log, meta, property, todayUtc);
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const activeCount = allDtos.filter((i) => i.status === 'ACTIVE').length;
    const scheduledCount = allDtos.filter((i) => i.status === 'SCHEDULED').length;
    const expiredCount = allDtos.filter((i) => i.status === 'EXPIRED').length;

    const filtered = allDtos
      .filter((item) => {
        if (!includeExpired && item.status === 'EXPIRED') {
          return false;
        }
        if (query.status && item.status !== query.status) {
          return false;
        }
        if (searchTerm) {
          const haystack = `${item.title} ${item.city} ${item.locality} ${item.category}`.toLowerCase();
          if (!haystack.includes(searchTerm)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const statusDiff = STATUS_SORT_ORDER[a.status] - STATUS_SORT_ORDER[b.status];
        if (statusDiff !== 0) return statusDiff;
        if (a.priority !== b.priority) return a.priority - b.priority;
        return a.startDate.localeCompare(b.startDate);
      });

    return {
      items: filtered,
      count: filtered.length,
      summary: {
        activeCount,
        scheduledCount,
        expiredCount,
        totalNonExpired: activeCount + scheduledCount,
      },
    };
  },

  async createFeaturedProperty(
    actorId: string,
    actorRole: UserRole,
    input: CreateFeaturedPropertyInput,
  ) {
    const todayUtc = getTodayUtc();
    const startDate = parseIsoDateStrict(input.startDate, 'Start date');
    const endDate = parseIsoDateStrict(input.endDate, 'Expiry date');

    if (endDate < startDate) {
      throw ApiError.badRequest('Expiry date must be on or after the start date');
    }
    if (endDate < todayUtc) {
      throw ApiError.badRequest('Expiry date cannot be in the past');
    }

    return prisma.$transaction(async (tx) => {
      const property = await tx.property.findUnique({
        where: { id: input.propertyId },
        select: PROPERTY_FEATURED_SELECT,
      });

      if (!property) {
        throw ApiError.notFound('Property not found');
      }

      if (!isPropertyEligible(property)) {
        throw ApiError.badRequest(
          'Only published, available properties can be added to featured listings',
        );
      }

      const existingSlots = await tx.auditLog.findMany({
        where: {
          entityType: FEATURED_ENTITY_TYPE,
          action: FEATURED_ACTIVE_ACTION,
          entityId: property.id,
        },
        select: {
          id: true,
          entityId: true,
          metadata: true,
        },
      });

      const overlapping = existingSlots.some((slot) => {
        const meta = parseSlotMetadata(slot);
        if (!meta) return false;
        return hasDateOverlap(startDate, endDate, meta.startDate, meta.endDate);
      });

      if (overlapping) {
        throw ApiError.conflict(
          'Property already has an overlapping featured schedule for the selected dates',
        );
      }

      const metadata: SlotMetadata = {
        propertyId: property.id,
        startDate,
        endDate,
        priority: input.priority,
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      };

      const createdLog = await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: FEATURED_ACTIVE_ACTION,
          entityType: FEATURED_ENTITY_TYPE,
          entityId: property.id,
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

      await syncPropertyFeaturedFlag(tx, property.id, todayUtc);

      return mapFeaturedPropertyDto(createdLog, metadata, property, todayUtc);
    });
  },

  async updateFeaturedProperty(
    slotId: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateFeaturedPropertyInput,
  ) {
    const todayUtc = getTodayUtc();

    const existingLog = await prisma.auditLog.findUnique({
      where: { id: slotId },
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
      !existingLog ||
      existingLog.entityType !== FEATURED_ENTITY_TYPE ||
      existingLog.action !== FEATURED_ACTIVE_ACTION
    ) {
      throw ApiError.notFound('Featured property listing not found');
    }

    const currentMeta = parseSlotMetadata(existingLog);
    if (!currentMeta) {
      throw ApiError.notFound('Featured property listing metadata is invalid');
    }

    const nextStartDate = input.startDate
      ? parseIsoDateStrict(input.startDate, 'Start date')
      : currentMeta.startDate;
    const nextEndDate = input.endDate
      ? parseIsoDateStrict(input.endDate, 'Expiry date')
      : currentMeta.endDate;
    const nextPriority = input.priority ?? currentMeta.priority;
    const nextNote =
      input.note !== undefined ? input.note.trim() || undefined : currentMeta.note;

    if (nextEndDate < nextStartDate) {
      throw ApiError.badRequest('Expiry date must be on or after the start date');
    }
    if ((input.startDate || input.endDate) && nextEndDate < todayUtc) {
      throw ApiError.badRequest('Expiry date cannot be in the past');
    }

    return prisma.$transaction(async (tx) => {
      const property = await tx.property.findUnique({
        where: { id: currentMeta.propertyId },
        select: PROPERTY_FEATURED_SELECT,
      });

      if (!property) {
        throw ApiError.notFound('Property not found');
      }

      if (!isPropertyEligible(property)) {
        throw ApiError.badRequest(
          'Only published, available properties can be updated in featured listings',
        );
      }

      const siblingSlots = await tx.auditLog.findMany({
        where: {
          entityType: FEATURED_ENTITY_TYPE,
          action: FEATURED_ACTIVE_ACTION,
          entityId: property.id,
          id: { not: slotId },
        },
        select: {
          id: true,
          entityId: true,
          metadata: true,
        },
      });

      const overlapping = siblingSlots.some((slot) => {
        const meta = parseSlotMetadata(slot);
        if (!meta) return false;
        return hasDateOverlap(nextStartDate, nextEndDate, meta.startDate, meta.endDate);
      });

      if (overlapping) {
        throw ApiError.conflict(
          'Updated dates overlap with another featured schedule for this property',
        );
      }

      const updatedMetadata: SlotMetadata = {
        propertyId: property.id,
        startDate: nextStartDate,
        endDate: nextEndDate,
        priority: nextPriority,
        ...(nextNote ? { note: nextNote } : {}),
      };

      const updatedLog = await tx.auditLog.update({
        where: { id: slotId },
        data: {
          actorId,
          actorRole,
          metadata: updatedMetadata as unknown as Prisma.InputJsonValue,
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

      await syncPropertyFeaturedFlag(tx, property.id, todayUtc);

      return mapFeaturedPropertyDto(updatedLog, updatedMetadata, property, todayUtc);
    });
  },

  async removeFeaturedProperty(
    slotId: string,
    actorId: string,
    actorRole: UserRole,
  ) {
    const todayUtc = getTodayUtc();

    const existingLog = await prisma.auditLog.findUnique({
      where: { id: slotId },
      select: {
        id: true,
        entityType: true,
        entityId: true,
        action: true,
        metadata: true,
      },
    });

    if (
      !existingLog ||
      existingLog.entityType !== FEATURED_ENTITY_TYPE ||
      existingLog.action !== FEATURED_ACTIVE_ACTION
    ) {
      throw ApiError.notFound('Featured property listing not found');
    }

    const currentMeta = parseSlotMetadata(existingLog);
    const propertyId = currentMeta?.propertyId ?? existingLog.entityId;

    return prisma.$transaction(async (tx) => {
      await tx.auditLog.update({
        where: { id: slotId },
        data: {
          action: FEATURED_REMOVED_ACTION,
          actorId,
          actorRole,
          metadata: {
            ...(currentMeta ?? { propertyId }),
            removedAt: new Date().toISOString(),
            removedById: actorId,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      const property = await tx.property.findUnique({
        where: { id: propertyId },
        select: { id: true },
      });

      if (property) {
        await syncPropertyFeaturedFlag(tx, propertyId, todayUtc);
      }

      return {
        id: slotId,
        propertyId,
        removed: true,
      };
    });
  },
};
