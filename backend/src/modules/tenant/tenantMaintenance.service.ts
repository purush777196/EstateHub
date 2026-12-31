import {
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceStatus,
  NotificationType,
  Prisma,
  RentalAgreementStatus,
  type UserRole,
} from '@prisma/client';
import sharp from 'sharp';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const MAX_MAINTENANCE_IMAGE_BYTES = 5 * 1024 * 1024;

const ACTIVE_TENANCY_STATUSES: RentalAgreementStatus[] = [
  RentalAgreementStatus.ACTIVE,
  RentalAgreementStatus.EXPIRING_SOON,
  RentalAgreementStatus.RENEWAL_REQUESTED,
];

const MAINTENANCE_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      addressLine: true,
      location: { select: { city: true } },
    },
  },
  tenant: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
  owner: {
    select: {
      id: true,
      email: true,
      profile: { select: { fullName: true } },
    },
  },
} satisfies Prisma.MaintenanceRequestInclude;

type MaintenanceWithRelations = Prisma.MaintenanceRequestGetPayload<{
  include: typeof MAINTENANCE_INCLUDE;
}>;

export interface CreateMaintenanceInput {
  agreementId?: string;
  propertyId?: string;
  title: string;
  description: string;
  category: MaintenanceCategory;
  priority: MaintenancePriority;
  attachmentBase64?: string;
  attachmentName?: string;
}

export interface ListMaintenanceQuery {
  status?: MaintenanceStatus;
  search?: string;
}

async function sanitizeAndEncodeImageBuffer(
  buffer: Buffer,
  expectedFormat?: string,
  originalName?: string,
): Promise<{ attachmentUrl: string; attachmentName: string }> {
  if (buffer.length === 0) {
    throw ApiError.badRequest('Uploaded image attachment is empty');
  }
  if (buffer.length > MAX_MAINTENANCE_IMAGE_BYTES) {
    throw new ApiError(413, 'Image attachment exceeds 5 MB limit');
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
      .resize({ width: 1200, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.badRequest(
      'Invalid image attachment: upload a valid non-animated JPG, PNG, or WebP image up to 5 MB',
    );
  }

  const safeBaseName = (originalName || 'maintenance-attachment')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.[^.]+$/, '');

  return {
    attachmentUrl: `data:image/webp;base64,${webpBytes.toString('base64')}`,
    attachmentName: `${safeBaseName || 'attachment'}.webp`,
  };
}

export async function validateMaintenanceImageInput(
  file?: Express.Multer.File,
  attachmentBase64?: string,
  attachmentName?: string,
): Promise<{ attachmentUrl: string | null; attachmentName: string | null }> {
  if (file) {
    const ext = file.originalname.split('.').pop()?.toLowerCase();
    const expectedFromMime = file.mimetype.startsWith('image/')
      ? file.mimetype.slice(6).toLowerCase()
      : undefined;
    if (
      !expectedFromMime ||
      !['jpeg', 'png', 'webp'].includes(expectedFromMime) ||
      (ext && (ext === 'jpg' ? 'jpeg' : ext) !== expectedFromMime)
    ) {
      throw ApiError.badRequest(
        'Invalid image attachment: upload a valid JPG, PNG, or WebP image up to 5 MB',
      );
    }
    return sanitizeAndEncodeImageBuffer(
      file.buffer,
      expectedFromMime,
      file.originalname,
    );
  }

  if (attachmentBase64 && attachmentBase64.trim()) {
    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(
      attachmentBase64.trim(),
    );
    if (!match) {
      throw ApiError.badRequest(
        'Invalid image attachment: must be a base64 JPG, PNG, or WebP data URL',
      );
    }

    const declaredFormat = match[1].toLowerCase();
    const decoded = Buffer.from(match[2], 'base64');
    return sanitizeAndEncodeImageBuffer(decoded, declaredFormat, attachmentName);
  }

  return { attachmentUrl: null, attachmentName: null };
}

function mapMaintenanceDto(item: MaintenanceWithRelations) {
  return {
    id: item.id,
    agreementId: item.agreementId,
    propertyId: item.propertyId,
    propertyTitle: item.property.title,
    propertyAddress: item.property.addressLine,
    propertyCity: item.property.location?.city ?? '',
    tenantId: item.tenantId,
    tenantName: item.tenant.profile?.fullName ?? item.tenant.email,
    ownerId: item.ownerId,
    ownerName: item.owner.profile?.fullName ?? item.owner.email,
    title: item.title,
    description: item.description,
    category: item.category,
    priority: item.priority,
    status: item.status,
    attachmentUrl: item.attachmentUrl,
    attachmentName: item.attachmentName,
    assignedVendor: item.assignedVendor,
    estimatedCost: item.estimatedCost ? Number(item.estimatedCost) : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export const tenantMaintenanceService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async findMaintenanceTenantId(requestId: string): Promise<string | null> {
    const req = await prisma.maintenanceRequest.findUnique({
      where: { id: requestId },
      select: { tenantId: true },
    });
    return req?.tenantId ?? null;
  },

  async listMaintenanceRequests(
    tenantId: string,
    query: ListMaintenanceQuery = {},
  ) {
    const search = query.search?.trim();
    const where: Prisma.MaintenanceRequestWhereInput = {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
              { property: { title: { contains: search, mode: 'insensitive' } } },
              { assignedVendor: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const records = await prisma.maintenanceRequest.findMany({
      where,
      include: MAINTENANCE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    const items = records.map(mapMaintenanceDto);
    return {
      items,
      count: items.length,
    };
  },

  async getMaintenanceRequestById(requestId: string) {
    const record = await prisma.maintenanceRequest.findUnique({
      where: { id: requestId },
      include: MAINTENANCE_INCLUDE,
    });

    if (!record) {
      throw ApiError.notFound('Maintenance request not found');
    }

    return mapMaintenanceDto(record);
  },

  async createMaintenanceRequest(
    tenantId: string,
    actorRole: UserRole,
    input: CreateMaintenanceInput,
    uploadedFile?: Express.Multer.File,
    requestId?: string,
  ) {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const activeAgreement = await prisma.rentalAgreement.findFirst({
      where: {
        tenantId,
        status: { in: ACTIVE_TENANCY_STATUSES },
        endDate: { gte: todayStart },
        ...(input.agreementId ? { id: input.agreementId } : {}),
        ...(input.propertyId ? { propertyId: input.propertyId } : {}),
      },
      select: {
        id: true,
        propertyId: true,
        ownerId: true,
        property: { select: { title: true } },
      },
      orderBy: { endDate: 'desc' },
    });

    if (!activeAgreement) {
      throw ApiError.badRequest(
        'Maintenance requests can only be submitted for active tenancies',
      );
    }

    const { attachmentUrl, attachmentName } =
      await validateMaintenanceImageInput(
        uploadedFile,
        input.attachmentBase64,
        input.attachmentName,
      );

    const created = await prisma.$transaction(async (tx) => {
      const record = await tx.maintenanceRequest.create({
        data: {
          agreementId: activeAgreement.id,
          propertyId: activeAgreement.propertyId,
          tenantId,
          ownerId: activeAgreement.ownerId,
          title: input.title,
          description: input.description,
          category: input.category,
          priority: input.priority,
          status: MaintenanceStatus.OPEN,
          attachmentUrl,
          attachmentName,
        },
        include: MAINTENANCE_INCLUDE,
      });

      await tx.notification.create({
        data: {
          userId: activeAgreement.ownerId,
          title: 'New Maintenance Request',
          message: `${input.title} (${input.category} • ${input.priority}) raised for ${activeAgreement.property.title}.`,
          type:
            input.priority === MaintenancePriority.URGENT
              ? NotificationType.ALERT
              : NotificationType.INFO,
          link: '/owner/maintenance',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: tenantId,
          actorRole,
          action: 'TENANT_MAINTENANCE_CREATED',
          entityType: 'MAINTENANCE_REQUEST',
          entityId: record.id,
          requestId,
          metadata: {
            agreementId: activeAgreement.id,
            propertyId: activeAgreement.propertyId,
            ownerId: activeAgreement.ownerId,
            category: input.category,
            priority: input.priority,
          },
        },
      });

      return record;
    });

    return mapMaintenanceDto(created);
  },
};
