import {
  Prisma,
  RentalAgreementStatus,
  type UserRole,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

const AGREEMENT_INCLUDE = {
  property: {
    select: {
      id: true,
      title: true,
      addressLine: true,
      location: { select: { city: true, locality: true } },
    },
  },
  tenant: {
    select: {
      id: true,
      email: true,
      phone: true,
      profile: { select: { fullName: true } },
    },
  },
  owner: {
    select: {
      id: true,
      email: true,
      phone: true,
      profile: { select: { fullName: true } },
    },
  },
} satisfies Prisma.RentalAgreementInclude;

type AgreementWithRelations = Prisma.RentalAgreementGetPayload<{
  include: typeof AGREEMENT_INCLUDE;
}>;

export interface ListTenantAgreementsQuery {
  status?: RentalAgreementStatus;
  search?: string;
}

export type AgreementDownloadResult =
  | { type: 'buffer'; fileName: string; buffer: Buffer }
  | { type: 'redirect'; fileName: string; url: string };

export function calculateRemainingLeaseDuration(
  startDate: Date,
  endDate: Date,
  status: RentalAgreementStatus,
  now = new Date(),
) {
  const startUtc = Date.UTC(
    startDate.getUTCFullYear(),
    startDate.getUTCMonth(),
    startDate.getUTCDate(),
  );
  const endUtc = Date.UTC(
    endDate.getUTCFullYear(),
    endDate.getUTCMonth(),
    endDate.getUTCDate(),
  );
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  const totalDays = Math.max(0, Math.round((endUtc - startUtc) / 86_400_000));

  if (
    status === RentalAgreementStatus.EXPIRED ||
    status === RentalAgreementStatus.TERMINATED ||
    endUtc < todayUtc
  ) {
    return {
      totalDays,
      remainingDays: 0,
      remainingDurationLabel:
        status === RentalAgreementStatus.TERMINATED ? 'Terminated' : 'Expired',
    };
  }

  const remainingDays = Math.max(0, Math.round((endUtc - todayUtc) / 86_400_000));
  if (remainingDays === 0) {
    return {
      totalDays,
      remainingDays: 0,
      remainingDurationLabel: 'Ends today',
    };
  }

  if (remainingDays < 30) {
    return {
      totalDays,
      remainingDays,
      remainingDurationLabel: `${remainingDays} day${remainingDays === 1 ? '' : 's'} remaining`,
    };
  }

  const months = Math.floor(remainingDays / 30);
  const days = remainingDays % 30;
  const remainingDurationLabel =
    days > 0
      ? `${months} mo ${days}d remaining`
      : `${months} month${months === 1 ? '' : 's'} remaining`;

  return {
    totalDays,
    remainingDays,
    remainingDurationLabel,
  };
}

function sanitizePdfFilename(rawName: string | null | undefined, id: string): string {
  const fallback = `rental-agreement-${id.slice(0, 8)}.pdf`;
  if (!rawName || !rawName.trim()) return fallback;
  const cleaned = rawName.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!cleaned) return fallback;
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

function mapAgreementDto(agr: AgreementWithRelations) {
  const hasDocument = Boolean(
    (agr.documentContent && agr.documentContent.length > 0) || agr.documentUrl,
  );
  const duration = calculateRemainingLeaseDuration(
    agr.startDate,
    agr.endDate,
    agr.status,
  );

  return {
    id: agr.id,
    propertyId: agr.propertyId,
    propertyTitle: agr.property.title,
    propertyAddress: agr.property.addressLine,
    propertyCity: agr.property.location?.city ?? '',
    propertyLocality: agr.property.location?.locality ?? '',
    tenantId: agr.tenantId,
    tenantName: agr.tenant.profile?.fullName ?? agr.tenant.email,
    tenantEmail: agr.tenant.email,
    tenantPhone: agr.tenant.phone ?? '',
    ownerId: agr.ownerId,
    ownerName: agr.owner.profile?.fullName ?? agr.owner.email,
    ownerEmail: agr.owner.email,
    ownerPhone: agr.owner.phone ?? '',
    monthlyRent: Number(agr.monthlyRent),
    securityDeposit: Number(agr.securityDeposit),
    startDate: agr.startDate.toISOString().slice(0, 10),
    endDate: agr.endDate.toISOString().slice(0, 10),
    status: agr.status,
    terms: agr.terms,
    hasDocument,
    documentName: hasDocument
      ? sanitizePdfFilename(agr.documentName, agr.id)
      : null,
    remainingDays: duration.remainingDays,
    totalDays: duration.totalDays,
    remainingDurationLabel: duration.remainingDurationLabel,
    createdAt: agr.createdAt.toISOString(),
    updatedAt: agr.updatedAt.toISOString(),
  };
}

export const tenantAgreementService = {
  async findOwnerUserId(userId: string): Promise<string | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    return user?.id ?? null;
  },

  async findAgreementTenantId(agreementId: string): Promise<string | null> {
    const agreement = await prisma.rentalAgreement.findUnique({
      where: { id: agreementId },
      select: { tenantId: true },
    });
    return agreement?.tenantId ?? null;
  },

  async listTenantAgreements(
    tenantId: string,
    query: ListTenantAgreementsQuery = {},
  ) {
    const search = query.search?.trim();
    const where: Prisma.RentalAgreementWhereInput = {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { property: { title: { contains: search, mode: 'insensitive' } } },
              { property: { addressLine: { contains: search, mode: 'insensitive' } } },
              {
                property: {
                  location: { city: { contains: search, mode: 'insensitive' } },
                },
              },
              {
                owner: {
                  profile: { fullName: { contains: search, mode: 'insensitive' } },
                },
              },
            ],
          }
        : {}),
    };

    const records = await prisma.rentalAgreement.findMany({
      where,
      include: AGREEMENT_INCLUDE,
      orderBy: [{ endDate: 'desc' }, { createdAt: 'desc' }],
    });

    const items = records.map(mapAgreementDto);
    return {
      items,
      count: items.length,
    };
  },

  async getTenantAgreementById(agreementId: string) {
    const record = await prisma.rentalAgreement.findUnique({
      where: { id: agreementId },
      include: AGREEMENT_INCLUDE,
    });

    if (!record) {
      throw ApiError.notFound('Rental agreement not found');
    }

    return mapAgreementDto(record);
  },

  async getAuthorizedAgreementDownload(
    agreementId: string,
    actorId: string,
    actorRole: UserRole,
    requestId?: string,
  ): Promise<AgreementDownloadResult> {
    const record = await prisma.rentalAgreement.findUnique({
      where: { id: agreementId },
      select: {
        id: true,
        tenantId: true,
        documentName: true,
        documentUrl: true,
        documentContent: true,
      },
    });

    if (!record) {
      throw ApiError.notFound('Rental agreement not found');
    }

    if (record.tenantId !== actorId && actorRole !== 'SUPER_ADMIN') {
      throw ApiError.forbidden('You do not have permission to access this agreement document');
    }

    const fileName = sanitizePdfFilename(record.documentName, record.id);

    if (record.documentContent && record.documentContent.length > 0) {
      await prisma.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'TENANT_AGREEMENT_DOWNLOADED',
          entityType: 'RENTAL_AGREEMENT',
          entityId: record.id,
          requestId,
          metadata: { fileName, delivery: 'BINARY_PDF' },
        },
      });

      return {
        type: 'buffer',
        fileName,
        buffer: Buffer.from(record.documentContent),
      };
    }

    if (
      record.documentUrl &&
      (record.documentUrl.startsWith('https://') ||
        record.documentUrl.startsWith('http://'))
    ) {
      await prisma.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: 'TENANT_AGREEMENT_DOWNLOADED',
          entityType: 'RENTAL_AGREEMENT',
          entityId: record.id,
          requestId,
          metadata: { fileName, delivery: 'REDIRECT_URL' },
        },
      });

      return {
        type: 'redirect',
        fileName,
        url: record.documentUrl,
      };
    }

    throw ApiError.notFound(
      'Authorized rental agreement PDF is not available for this lease',
    );
  },
};
