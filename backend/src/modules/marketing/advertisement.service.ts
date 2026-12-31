import { AuditLog, Prisma, PropertyStatus, type UserRole } from '@prisma/client';
import sharp from 'sharp';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const ADVERTISEMENT_ENTITY_TYPE = 'MARKETING_ADVERTISEMENT';
export const ADVERTISEMENT_ACTIVE_ACTION = 'MARKETING_ADVERTISEMENT_RECORD';
export const ADVERTISEMENT_REMOVED_ACTION = 'MARKETING_ADVERTISEMENT_REMOVED';
export const MAX_BANNER_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export type BannerPlacement =
  | 'HOME_HERO'
  | 'SEARCH_SIDEBAR'
  | 'LISTING_SPOTLIGHT'
  | 'CATEGORY_TOP';

export type AdvertisementStatus = 'ACTIVE' | 'SCHEDULED' | 'INACTIVE' | 'EXPIRED';

export interface CreateAdvertisementInput {
  title: string;
  description: string;
  propertyId: string;
  placement: BannerPlacement;
  startDate: string;
  endDate: string;
  isActive?: boolean;
  bannerImageBase64?: string;
  bannerFileName?: string;
  approvedMediaUrl?: string;
}

export interface UpdateAdvertisementInput {
  title?: string;
  description?: string;
  propertyId?: string;
  placement?: BannerPlacement;
  startDate?: string;
  endDate?: string;
  isActive?: boolean;
  bannerImageBase64?: string;
  bannerFileName?: string;
  approvedMediaUrl?: string;
}

export interface ListAdvertisementsQuery {
  status?: AdvertisementStatus;
  placement?: BannerPlacement;
  search?: string;
  includeExpired?: boolean;
}

interface AdvertisementMetadata {
  title: string;
  description: string;
  propertyId: string;
  placement: BannerPlacement;
  bannerImageUrl: string;
  bannerFileName: string;
  bannerMimeType: string;
  bannerSizeBytes: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

type AdvertisementLogWithActor = AuditLog & {
  actor?: {
    email: string;
    profile: { fullName: string | null } | null;
  } | null;
};

const TARGET_PROPERTY_SELECT = {
  id: true,
  title: true,
  slug: true,
  price: true,
  status: true,
  archivedAt: true,
  location: {
    select: {
      city: true,
      locality: true,
    },
  },
  images: {
    select: {
      url: true,
      isCover: true,
    },
    orderBy: [{ isCover: 'desc' as const }, { sortOrder: 'asc' as const }],
  },
} satisfies Prisma.PropertySelect;

type TargetPropertyRecord = Prisma.PropertyGetPayload<{
  select: typeof TARGET_PROPERTY_SELECT;
}>;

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

export function computeAdvertisementStatus(
  startDate: string,
  endDate: string,
  isActive: boolean,
  todayUtc = getTodayUtc(),
): AdvertisementStatus {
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

function decodeBase64Banner(base64Input: string): { buffer: Buffer; expectedFormat: string } {
  const match = base64Input.match(
    /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i,
  );
  if (!match) {
    throw ApiError.badRequest(
      'Banner image must be a valid JPG, PNG, or WebP data URL or uploaded file',
    );
  }
  const rawFormat = match[1].toLowerCase();
  const expectedFormat = rawFormat === 'jpg' ? 'jpeg' : rawFormat;
  const buffer = Buffer.from(match[2], 'base64');
  return { buffer, expectedFormat };
}

async function sanitizeAndValidateBannerBuffer(
  buffer: Buffer,
  expectedFormat?: string,
  originalName?: string,
): Promise<{
  bannerImageUrl: string;
  bannerFileName: string;
  bannerMimeType: string;
  bannerSizeBytes: number;
}> {
  if (buffer.length === 0) {
    throw ApiError.badRequest('Banner image file cannot be empty');
  }
  if (buffer.length > MAX_BANNER_IMAGE_BYTES) {
    throw new ApiError(413, 'Banner image exceeds the 5 MB maximum size limit');
  }

  let webpBytes: Buffer;
  try {
    const image = sharp(buffer, {
      failOn: 'warning',
      limitInputPixels: 40000000,
    });
    const metadata = await image.metadata();
    if (
      !metadata.format ||
      !['jpeg', 'png', 'webp'].includes(metadata.format) ||
      (metadata.pages ?? 1) > 1
    ) {
      throw new Error('Unsupported image format');
    }

    if (
      expectedFormat &&
      (expectedFormat === 'jpg' ? 'jpeg' : expectedFormat) !== metadata.format
    ) {
      throw new Error('Mismatched image content');
    }

    webpBytes = await image
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.badRequest(
      'Invalid banner image: upload a valid non-animated JPG, PNG, or WebP image up to 5 MB',
    );
  }

  const safeBaseName = (originalName || 'ad-banner')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.[^.]+$/, '');

  return {
    bannerImageUrl: `data:image/webp;base64,${webpBytes.toString('base64')}`,
    bannerFileName: `${safeBaseName || 'ad-banner'}.webp`,
    bannerMimeType: 'image/webp',
    bannerSizeBytes: webpBytes.length,
  };
}

async function resolveApprovedBannerMedia(
  property: TargetPropertyRecord,
  options: {
    file?: Express.Multer.File;
    bannerImageBase64?: string;
    bannerFileName?: string;
    approvedMediaUrl?: string;
  },
): Promise<{
  bannerImageUrl: string;
  bannerFileName: string;
  bannerMimeType: string;
  bannerSizeBytes: number;
}> {
  if (options.file) {
    const ext = options.file.originalname.split('.').pop()?.toLowerCase();
    const expectedFromMime = options.file.mimetype.startsWith('image/')
      ? options.file.mimetype.slice(6).toLowerCase()
      : undefined;

    if (
      !expectedFromMime ||
      !['jpeg', 'png', 'webp'].includes(expectedFromMime) ||
      (ext && (ext === 'jpg' ? 'jpeg' : ext) !== expectedFromMime)
    ) {
      throw ApiError.badRequest(
        'Invalid banner file: only JPG, PNG, or WebP images up to 5 MB are allowed',
      );
    }

    return sanitizeAndValidateBannerBuffer(
      options.file.buffer,
      expectedFromMime,
      options.file.originalname,
    );
  }

  if (options.bannerImageBase64) {
    const { buffer, expectedFormat } = decodeBase64Banner(options.bannerImageBase64);
    return sanitizeAndValidateBannerBuffer(
      buffer,
      expectedFormat,
      options.bannerFileName,
    );
  }

  if (options.approvedMediaUrl) {
    const cleanUrl = options.approvedMediaUrl.trim();
    const matchesPropertyMedia = property.images.some((img) => img.url === cleanUrl);
    const isApprovedUploadPath = /^\/uploads\/properties\/[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png)$/i.test(
      cleanUrl,
    );

    if (!matchesPropertyMedia && !isApprovedUploadPath) {
      throw ApiError.badRequest(
        'Only approved property media or uploaded JPG/PNG/WebP banner images are permitted',
      );
    }

    return {
      bannerImageUrl: cleanUrl,
      bannerFileName: options.bannerFileName?.trim() || 'approved-property-media.webp',
      bannerMimeType: 'image/webp',
      bannerSizeBytes: 0,
    };
  }

  throw ApiError.badRequest(
    'Provide a banner image upload (JPG, PNG, or WebP) or select approved property media',
  );
}

function parseAdvertisementMetadata(
  log: Pick<AuditLog, 'metadata'>,
): AdvertisementMetadata | null {
  if (!log.metadata || typeof log.metadata !== 'object' || Array.isArray(log.metadata)) {
    return null;
  }
  const m = log.metadata as Record<string, unknown>;
  const title = typeof m.title === 'string' ? m.title.trim() : '';
  const description = typeof m.description === 'string' ? m.description.trim() : '';
  const propertyId = typeof m.propertyId === 'string' ? m.propertyId.trim() : '';
  const placement =
    m.placement === 'HOME_HERO' ||
    m.placement === 'SEARCH_SIDEBAR' ||
    m.placement === 'LISTING_SPOTLIGHT' ||
    m.placement === 'CATEGORY_TOP'
      ? m.placement
      : null;
  const bannerImageUrl =
    typeof m.bannerImageUrl === 'string' ? m.bannerImageUrl.trim() : '';
  const bannerFileName =
    typeof m.bannerFileName === 'string' ? m.bannerFileName.trim() : 'ad-banner.webp';
  const bannerMimeType =
    typeof m.bannerMimeType === 'string' ? m.bannerMimeType.trim() : 'image/webp';
  const bannerSizeBytes =
    typeof m.bannerSizeBytes === 'number' && Number.isFinite(m.bannerSizeBytes)
      ? m.bannerSizeBytes
      : 0;
  const startDate = typeof m.startDate === 'string' ? m.startDate.trim() : '';
  const endDate = typeof m.endDate === 'string' ? m.endDate.trim() : '';
  const isActive = typeof m.isActive === 'boolean' ? m.isActive : true;

  if (!title || !description || !propertyId || !placement || !bannerImageUrl || !startDate || !endDate) {
    return null;
  }

  return {
    title,
    description,
    propertyId,
    placement,
    bannerImageUrl,
    bannerFileName,
    bannerMimeType,
    bannerSizeBytes,
    startDate,
    endDate,
    isActive,
  };
}

function isPropertyEligible(property: {
  status: PropertyStatus;
  archivedAt: Date | null;
}): boolean {
  return property.status === PropertyStatus.PUBLISHED && property.archivedAt === null;
}

function mapAdvertisementDto(
  log: AdvertisementLogWithActor,
  meta: AdvertisementMetadata,
  property: TargetPropertyRecord,
  todayUtc = getTodayUtc(),
) {
  return {
    id: log.id,
    title: meta.title,
    description: meta.description,
    propertyId: property.id,
    propertyTitle: property.title,
    propertyCity: property.location.city,
    propertyLocality: property.location.locality,
    propertyPrice: Number(property.price),
    propertyStatus: property.status,
    placement: meta.placement,
    bannerImageUrl: meta.bannerImageUrl,
    bannerFileName: meta.bannerFileName,
    bannerMimeType: meta.bannerMimeType,
    bannerSizeBytes: meta.bannerSizeBytes,
    startDate: meta.startDate,
    endDate: meta.endDate,
    isActive: meta.isActive,
    status: computeAdvertisementStatus(
      meta.startDate,
      meta.endDate,
      meta.isActive,
      todayUtc,
    ),
    managedBy: log.actor?.profile?.fullName ?? log.actor?.email ?? 'Marketing Manager',
    createdAt: log.createdAt.toISOString(),
  };
}

const STATUS_SORT_ORDER: Record<AdvertisementStatus, number> = {
  ACTIVE: 0,
  SCHEDULED: 1,
  INACTIVE: 2,
  EXPIRED: 3,
};

export const advertisementService = {
  async listAdvertisements(
    query: ListAdvertisementsQuery = {},
    options: { publicOnly?: boolean } = {},
  ) {
    const todayUtc = getTodayUtc();

    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: ADVERTISEMENT_ENTITY_TYPE,
        action: ADVERTISEMENT_ACTIVE_ACTION,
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

    const parsedLogs: Array<{
      log: AdvertisementLogWithActor;
      meta: AdvertisementMetadata;
    }> = [];
    for (const log of logs) {
      const meta = parseAdvertisementMetadata(log);
      if (meta) {
        parsedLogs.push({ log, meta });
      }
    }

    const propertyIds = [...new Set(parsedLogs.map((entry) => entry.meta.propertyId))];
    const properties =
      propertyIds.length > 0
        ? await prisma.property.findMany({
            where: { id: { in: propertyIds } },
            select: TARGET_PROPERTY_SELECT,
          })
        : [];
    const propertyMap = new Map(properties.map((p) => [p.id, p]));

    const includeExpired =
      !options.publicOnly &&
      (query.includeExpired === true || query.status === 'EXPIRED');

    const allDtos = parsedLogs
      .map(({ log, meta }) => {
        const property = propertyMap.get(meta.propertyId);
        if (!property) return null;
        if (!isPropertyEligible(property) && (options.publicOnly || !includeExpired)) {
          return null;
        }
        return mapAdvertisementDto(log, meta, property, todayUtc);
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const activeCount = allDtos.filter((i) => i.status === 'ACTIVE').length;
    const scheduledCount = allDtos.filter((i) => i.status === 'SCHEDULED').length;
    const inactiveCount = allDtos.filter((i) => i.status === 'INACTIVE').length;
    const expiredCount = allDtos.filter((i) => i.status === 'EXPIRED').length;

    const searchTerm = query.search?.trim().toLowerCase() ?? '';

    const filtered = allDtos
      .filter((item) => {
        if (options.publicOnly && item.status !== 'ACTIVE') {
          return false;
        }
        if (!includeExpired && item.status === 'EXPIRED') {
          return false;
        }
        if (!options.publicOnly && query.status && item.status !== query.status) {
          return false;
        }
        if (query.placement && item.placement !== query.placement) {
          return false;
        }
        if (searchTerm) {
          const text =
            `${item.title} ${item.description} ${item.propertyTitle} ${item.propertyCity} ${item.placement}`.toLowerCase();
          if (!text.includes(searchTerm)) return false;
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

  async createAdvertisement(
    actorId: string,
    actorRole: UserRole,
    input: CreateAdvertisementInput,
    file?: Express.Multer.File,
  ) {
    const todayUtc = getTodayUtc();
    const startDate = parseIsoDateStrict(input.startDate, 'Start date');
    const endDate = parseIsoDateStrict(input.endDate, 'Expiry date');

    if (endDate < startDate) {
      throw ApiError.badRequest('Advertisement expiry date must be on or after start date');
    }
    if (endDate < todayUtc) {
      throw ApiError.badRequest('Advertisement expiry date cannot be in the past');
    }

    const property = await prisma.property.findUnique({
      where: { id: input.propertyId },
      select: TARGET_PROPERTY_SELECT,
    });

    if (!property) {
      throw ApiError.notFound('Target property not found');
    }
    if (!isPropertyEligible(property)) {
      throw ApiError.badRequest(
        'Only published, available properties can be advertised',
      );
    }

    const media = await resolveApprovedBannerMedia(property, {
      file,
      bannerImageBase64: input.bannerImageBase64,
      bannerFileName: input.bannerFileName,
      approvedMediaUrl: input.approvedMediaUrl,
    });

    const metadata: AdvertisementMetadata = {
      title: input.title.trim(),
      description: input.description.trim(),
      propertyId: property.id,
      placement: input.placement,
      bannerImageUrl: media.bannerImageUrl,
      bannerFileName: media.bannerFileName,
      bannerMimeType: media.bannerMimeType,
      bannerSizeBytes: media.bannerSizeBytes,
      startDate,
      endDate,
      isActive: input.isActive ?? true,
    };

    const createdLog = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: ADVERTISEMENT_ACTIVE_ACTION,
        entityType: ADVERTISEMENT_ENTITY_TYPE,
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

    return mapAdvertisementDto(createdLog, metadata, property, todayUtc);
  },

  async updateAdvertisement(
    id: string,
    actorId: string,
    actorRole: UserRole,
    input: UpdateAdvertisementInput,
    file?: Express.Multer.File,
  ) {
    const todayUtc = getTodayUtc();

    const existingLog = await prisma.auditLog.findUnique({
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
      !existingLog ||
      existingLog.entityType !== ADVERTISEMENT_ENTITY_TYPE ||
      existingLog.action !== ADVERTISEMENT_ACTIVE_ACTION
    ) {
      throw ApiError.notFound('Advertisement not found');
    }

    const current = parseAdvertisementMetadata(existingLog);
    if (!current) {
      throw ApiError.notFound('Advertisement record is invalid');
    }

    const nextStartDate = input.startDate
      ? parseIsoDateStrict(input.startDate, 'Start date')
      : current.startDate;
    const nextEndDate = input.endDate
      ? parseIsoDateStrict(input.endDate, 'Expiry date')
      : current.endDate;

    if (nextEndDate < nextStartDate) {
      throw ApiError.badRequest('Advertisement expiry date must be on or after start date');
    }
    if ((input.startDate || input.endDate) && nextEndDate < todayUtc) {
      throw ApiError.badRequest('Advertisement expiry date cannot be in the past');
    }

    const nextActive = input.isActive !== undefined ? input.isActive : current.isActive;
    if (nextActive && nextEndDate < todayUtc) {
      throw ApiError.badRequest(
        'Cannot activate an expired advertisement without extending its expiry date',
      );
    }

    const nextPropertyId = input.propertyId ?? current.propertyId;
    const property = await prisma.property.findUnique({
      where: { id: nextPropertyId },
      select: TARGET_PROPERTY_SELECT,
    });

    if (!property) {
      throw ApiError.notFound('Target property not found');
    }
    if (!isPropertyEligible(property)) {
      throw ApiError.badRequest(
        'Only published, available properties can be advertised',
      );
    }

    let media = {
      bannerImageUrl: current.bannerImageUrl,
      bannerFileName: current.bannerFileName,
      bannerMimeType: current.bannerMimeType,
      bannerSizeBytes: current.bannerSizeBytes,
    };

    if (file || input.bannerImageBase64 || input.approvedMediaUrl) {
      media = await resolveApprovedBannerMedia(property, {
        file,
        bannerImageBase64: input.bannerImageBase64,
        bannerFileName: input.bannerFileName,
        approvedMediaUrl: input.approvedMediaUrl,
      });
    }

    const updatedMeta: AdvertisementMetadata = {
      title: input.title?.trim() ?? current.title,
      description: input.description?.trim() ?? current.description,
      propertyId: property.id,
      placement: input.placement ?? current.placement,
      bannerImageUrl: media.bannerImageUrl,
      bannerFileName: media.bannerFileName,
      bannerMimeType: media.bannerMimeType,
      bannerSizeBytes: media.bannerSizeBytes,
      startDate: nextStartDate,
      endDate: nextEndDate,
      isActive: nextActive,
    };

    const updatedLog = await prisma.auditLog.update({
      where: { id },
      data: {
        actorId,
        actorRole,
        entityId: property.id,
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

    return mapAdvertisementDto(updatedLog, updatedMeta, property, todayUtc);
  },

  async deleteAdvertisement(id: string, actorId: string, actorRole: UserRole) {
    const existingLog = await prisma.auditLog.findUnique({
      where: { id },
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
      existingLog.entityType !== ADVERTISEMENT_ENTITY_TYPE ||
      existingLog.action !== ADVERTISEMENT_ACTIVE_ACTION
    ) {
      throw ApiError.notFound('Advertisement not found');
    }

    const current = parseAdvertisementMetadata(existingLog);

    await prisma.auditLog.update({
      where: { id },
      data: {
        action: ADVERTISEMENT_REMOVED_ACTION,
        actorId,
        actorRole,
        metadata: {
          ...(current ?? { propertyId: existingLog.entityId }),
          removedAt: new Date().toISOString(),
          removedById: actorId,
        } as unknown as Prisma.InputJsonValue,
      },
    });

    return {
      id,
      removed: true,
    };
  },
};
