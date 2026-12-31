import { AccountStatus, AuditLog, Prisma, PropertyCategory, UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const AUDIENCE_ENTITY_TYPE = 'MARKETING_AUDIENCE_SEGMENT';
export const AUDIENCE_ACTIVE_ACTION = 'MARKETING_AUDIENCE_ACTIVE';
export const AUDIENCE_REMOVED_ACTION = 'MARKETING_AUDIENCE_REMOVED';

export type AudienceInterestCategory = 'BUYER' | 'TENANT' | 'BOTH';

export const FORBIDDEN_PROTECTED_ATTRIBUTES = [
  'age',
  'dob',
  'dateOfBirth',
  'birthDate',
  'gender',
  'sex',
  'religion',
  'caste',
  'race',
  'ethnicity',
  'nationality',
  'maritalStatus',
  'disability',
  'politicalOpinion',
  'sexualOrientation',
] as const;

export interface AudienceSegmentInput {
  name: string;
  description: string;
  preferredLocations: string[];
  preferredPropertyTypes: PropertyCategory[];
  budgetMin?: number;
  budgetMax?: number;
  interestCategory: AudienceInterestCategory;
}

export interface UpdateAudienceSegmentInput {
  name?: string;
  description?: string;
  preferredLocations?: string[];
  preferredPropertyTypes?: PropertyCategory[];
  budgetMin?: number | null;
  budgetMax?: number | null;
  interestCategory?: AudienceInterestCategory;
}

export interface ListAudiencesQuery {
  interestCategory?: AudienceInterestCategory;
  propertyType?: PropertyCategory;
  search?: string;
}

interface AudienceSegmentMetadata {
  name: string;
  description: string;
  preferredLocations: string[];
  preferredPropertyTypes: PropertyCategory[];
  budgetMin?: number;
  budgetMax?: number;
  interestCategory: AudienceInterestCategory;
  consentedPreferencesOnly: true;
}

type AudienceLogWithActor = AuditLog & {
  actor?: {
    email: string;
    profile: { fullName: string | null } | null;
  } | null;
};

export function assertNoProtectedCharacteristics(payload: Record<string, unknown>): void {
  const lowerForbidden = new Set(
    FORBIDDEN_PROTECTED_ATTRIBUTES.map((attr) => attr.toLowerCase()),
  );
  for (const key of Object.keys(payload)) {
    if (lowerForbidden.has(key.toLowerCase())) {
      throw ApiError.badRequest(
        `Protected characteristic "${key}" is prohibited in audience segmentation`,
      );
    }
  }
}

function normalizeLocations(locations: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of locations) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

function parseAudienceMetadata(
  log: Pick<AuditLog, 'metadata'>,
): AudienceSegmentMetadata | null {
  if (!log.metadata || typeof log.metadata !== 'object' || Array.isArray(log.metadata)) {
    return null;
  }
  const m = log.metadata as Record<string, unknown>;
  const name = typeof m.name === 'string' ? m.name.trim() : '';
  const description = typeof m.description === 'string' ? m.description.trim() : '';
  const preferredLocations = Array.isArray(m.preferredLocations)
    ? m.preferredLocations.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];
  const validCategories = new Set<string>(Object.values(PropertyCategory));
  const preferredPropertyTypes = Array.isArray(m.preferredPropertyTypes)
    ? m.preferredPropertyTypes.filter(
        (x): x is PropertyCategory => typeof x === 'string' && validCategories.has(x),
      )
    : [];
  const budgetMin =
    typeof m.budgetMin === 'number' && Number.isFinite(m.budgetMin)
      ? m.budgetMin
      : undefined;
  const budgetMax =
    typeof m.budgetMax === 'number' && Number.isFinite(m.budgetMax)
      ? m.budgetMax
      : undefined;
  const interestCategory =
    m.interestCategory === 'BUYER' ||
    m.interestCategory === 'TENANT' ||
    m.interestCategory === 'BOTH'
      ? m.interestCategory
      : null;

  if (!name || !description || !interestCategory) {
    return null;
  }

  return {
    name,
    description,
    preferredLocations,
    preferredPropertyTypes,
    budgetMin,
    budgetMax,
    interestCategory,
    consentedPreferencesOnly: true,
  };
}

function buildAudienceCountWhere(
  meta: Pick<
    AudienceSegmentMetadata,
    'interestCategory' | 'preferredLocations' | 'preferredPropertyTypes' | 'budgetMin' | 'budgetMax'
  >,
): Prisma.UserProfileWhereInput {
  const roles: UserRole[] =
    meta.interestCategory === 'BUYER'
      ? [UserRole.BUYER]
      : meta.interestCategory === 'TENANT'
        ? [UserRole.TENANT]
        : [UserRole.BUYER, UserRole.TENANT];

  const andClauses: Prisma.UserProfileWhereInput[] = [
    {
      user: {
        status: AccountStatus.ACTIVE,
        archivedAt: null,
        role: { in: roles },
      },
    },
  ];

  if (meta.preferredLocations.length > 0) {
    andClauses.push({
      OR: meta.preferredLocations.flatMap((loc) => [
        { preferredLocation: { contains: loc, mode: 'insensitive' as const } },
        { city: { contains: loc, mode: 'insensitive' as const } },
      ]),
    });
  }

  if (meta.preferredPropertyTypes.length > 0) {
    andClauses.push({
      preferredPropertyType: { in: meta.preferredPropertyTypes },
    });
  }

  if (meta.budgetMin !== undefined) {
    andClauses.push({
      OR: [{ budgetMax: { gte: meta.budgetMin } }, { budgetMin: { gte: meta.budgetMin } }],
    });
  }

  if (meta.budgetMax !== undefined) {
    andClauses.push({
      OR: [{ budgetMin: { lte: meta.budgetMax } }, { budgetMax: { lte: meta.budgetMax } }],
    });
  }

  return { AND: andClauses };
}

async function computeAggregateAudienceCount(
  meta: Pick<
    AudienceSegmentMetadata,
    'interestCategory' | 'preferredLocations' | 'preferredPropertyTypes' | 'budgetMin' | 'budgetMax'
  >,
): Promise<number> {
  // Privacy invariant: only invoke aggregate count() on consented profile preferences;
  // never fetch or expose user rows, names, emails, or personal identifiers.
  return prisma.userProfile.count({
    where: buildAudienceCountWhere(meta),
  });
}

function mapSegmentDto(
  log: AudienceLogWithActor,
  meta: AudienceSegmentMetadata,
  matchingAudienceCount: number,
) {
  return {
    id: log.id,
    name: meta.name,
    description: meta.description,
    preferredLocations: meta.preferredLocations,
    preferredPropertyTypes: meta.preferredPropertyTypes,
    budgetMin: meta.budgetMin ?? null,
    budgetMax: meta.budgetMax ?? null,
    interestCategory: meta.interestCategory,
    matchingAudienceCount,
    consentedPreferencesOnly: true,
    createdAt: log.createdAt.toISOString(),
  };
}

export const audienceService = {
  async listAudienceSegments(query: ListAudiencesQuery = {}) {
    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: AUDIENCE_ENTITY_TYPE,
        action: AUDIENCE_ACTIVE_ACTION,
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
      log: AudienceLogWithActor;
      meta: AudienceSegmentMetadata;
    }> = [];
    for (const log of logs) {
      const meta = parseAudienceMetadata(log);
      if (meta) {
        parsedLogs.push({ log, meta });
      }
    }

    const search = query.search?.trim().toLowerCase() ?? '';
    const matchingLogs = parsedLogs.filter(({ meta }) => {
      if (query.interestCategory && meta.interestCategory !== query.interestCategory) {
        return false;
      }
      if (
        query.propertyType &&
        meta.preferredPropertyTypes.length > 0 &&
        !meta.preferredPropertyTypes.includes(query.propertyType)
      ) {
        return false;
      }
      if (search) {
        const text =
          `${meta.name} ${meta.description} ${meta.preferredLocations.join(' ')} ${meta.preferredPropertyTypes.join(' ')} ${meta.interestCategory}`.toLowerCase();
        if (!text.includes(search)) return false;
      }
      return true;
    });

    const items = await Promise.all(
      matchingLogs.map(async ({ log, meta }) => {
        const count = await computeAggregateAudienceCount(meta);
        return mapSegmentDto(log, meta, count);
      }),
    );

    const distribution = {
      byInterest: [
        {
          category: 'BUYER',
          audienceCount: items
            .filter((i) => i.interestCategory === 'BUYER')
            .reduce((sum, i) => sum + i.matchingAudienceCount, 0),
        },
        {
          category: 'TENANT',
          audienceCount: items
            .filter((i) => i.interestCategory === 'TENANT')
            .reduce((sum, i) => sum + i.matchingAudienceCount, 0),
        },
        {
          category: 'BOTH',
          audienceCount: items
            .filter((i) => i.interestCategory === 'BOTH')
            .reduce((sum, i) => sum + i.matchingAudienceCount, 0),
        },
      ],
      bySegment: items.map((item) => ({
        name: item.name,
        audienceCount: item.matchingAudienceCount,
        interestCategory: item.interestCategory,
      })),
    };

    return {
      items,
      count: items.length,
      totalMatchingAudience: items.reduce(
        (sum, item) => sum + item.matchingAudienceCount,
        0,
      ),
      distribution,
    };
  },

  async createAudienceSegment(
    actorId: string,
    actorRole: UserRole,
    rawBody: Record<string, unknown>,
    input: AudienceSegmentInput,
  ) {
    assertNoProtectedCharacteristics(rawBody);

    if (
      input.budgetMin !== undefined &&
      input.budgetMax !== undefined &&
      input.budgetMax < input.budgetMin
    ) {
      throw ApiError.badRequest(
        'Maximum budget must be greater than or equal to minimum budget',
      );
    }

    const metadata: AudienceSegmentMetadata = {
      name: input.name.trim(),
      description: input.description.trim(),
      preferredLocations: normalizeLocations(input.preferredLocations),
      preferredPropertyTypes: [...new Set(input.preferredPropertyTypes)],
      ...(input.budgetMin !== undefined ? { budgetMin: input.budgetMin } : {}),
      ...(input.budgetMax !== undefined ? { budgetMax: input.budgetMax } : {}),
      interestCategory: input.interestCategory,
      consentedPreferencesOnly: true,
    };

    const matchingAudienceCount = await computeAggregateAudienceCount(metadata);

    const createdLog = await prisma.auditLog.create({
      data: {
        actorId,
        actorRole,
        action: AUDIENCE_ACTIVE_ACTION,
        entityType: AUDIENCE_ENTITY_TYPE,
        entityId: metadata.interestCategory,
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

    return mapSegmentDto(createdLog, metadata, matchingAudienceCount);
  },

  async updateAudienceSegment(
    id: string,
    actorId: string,
    actorRole: UserRole,
    rawBody: Record<string, unknown>,
    input: UpdateAudienceSegmentInput,
  ) {
    assertNoProtectedCharacteristics(rawBody);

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
      existing.entityType !== AUDIENCE_ENTITY_TYPE ||
      existing.action !== AUDIENCE_ACTIVE_ACTION
    ) {
      throw ApiError.notFound('Audience segment not found');
    }

    const current = parseAudienceMetadata(existing);
    if (!current) {
      throw ApiError.notFound('Audience segment record is invalid');
    }

    const nextBudgetMin =
      input.budgetMin === null
        ? undefined
        : input.budgetMin !== undefined
          ? input.budgetMin
          : current.budgetMin;
    const nextBudgetMax =
      input.budgetMax === null
        ? undefined
        : input.budgetMax !== undefined
          ? input.budgetMax
          : current.budgetMax;

    if (
      nextBudgetMin !== undefined &&
      nextBudgetMax !== undefined &&
      nextBudgetMax < nextBudgetMin
    ) {
      throw ApiError.badRequest(
        'Maximum budget must be greater than or equal to minimum budget',
      );
    }

    const updatedMeta: AudienceSegmentMetadata = {
      name: input.name?.trim() ?? current.name,
      description: input.description?.trim() ?? current.description,
      preferredLocations:
        input.preferredLocations !== undefined
          ? normalizeLocations(input.preferredLocations)
          : current.preferredLocations,
      preferredPropertyTypes:
        input.preferredPropertyTypes !== undefined
          ? [...new Set(input.preferredPropertyTypes)]
          : current.preferredPropertyTypes,
      ...(nextBudgetMin !== undefined ? { budgetMin: nextBudgetMin } : {}),
      ...(nextBudgetMax !== undefined ? { budgetMax: nextBudgetMax } : {}),
      interestCategory: input.interestCategory ?? current.interestCategory,
      consentedPreferencesOnly: true,
    };

    const matchingAudienceCount = await computeAggregateAudienceCount(updatedMeta);

    const updatedLog = await prisma.auditLog.update({
      where: { id },
      data: {
        actorId,
        actorRole,
        entityId: updatedMeta.interestCategory,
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

    return mapSegmentDto(updatedLog, updatedMeta, matchingAudienceCount);
  },

  async deleteAudienceSegment(id: string, actorId: string, actorRole: UserRole) {
    const existing = await prisma.auditLog.findUnique({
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
      !existing ||
      existing.entityType !== AUDIENCE_ENTITY_TYPE ||
      existing.action !== AUDIENCE_ACTIVE_ACTION
    ) {
      throw ApiError.notFound('Audience segment not found');
    }

    const current = parseAudienceMetadata(existing);

    await prisma.auditLog.update({
      where: { id },
      data: {
        action: AUDIENCE_REMOVED_ACTION,
        actorId,
        actorRole,
        metadata: {
          ...(current ?? { interestCategory: existing.entityId }),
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
