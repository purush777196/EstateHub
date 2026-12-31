import { AuditLog, CampaignStatus, Prisma, type UserRole } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ApiError } from '../../utils/apiError.js';

export const MARKETING_LEAD_ENTITY_TYPE = 'MARKETING_CAMPAIGN_LEAD';
export const MARKETING_LEAD_ACTION = 'MARKETING_CAMPAIGN_LEAD_RECORD';

export type MarketingLeadSource =
  | 'SEARCH_ADS'
  | 'SOCIAL_MEDIA'
  | 'EMAIL_CAMPAIGN'
  | 'FEATURED_BANNER'
  | 'ORGANIC_PORTAL'
  | 'REFERRAL';

export type MarketingLeadStatus = 'NEW' | 'CONTACTED' | 'CONVERTED' | 'CLOSED';

export const LEAD_SOURCE_LABELS: Record<MarketingLeadSource, string> = {
  SEARCH_ADS: 'Search Ads',
  SOCIAL_MEDIA: 'Social Media',
  EMAIL_CAMPAIGN: 'Email Campaign',
  FEATURED_BANNER: 'Featured Banner',
  ORGANIC_PORTAL: 'Organic Portal',
  REFERRAL: 'Referral',
};

const VALID_STATUS_TRANSITIONS: Record<MarketingLeadStatus, MarketingLeadStatus[]> = {
  NEW: ['CONTACTED', 'CONVERTED', 'CLOSED'],
  CONTACTED: ['CONVERTED', 'CLOSED'],
  CONVERTED: ['CLOSED'],
  CLOSED: [],
};

export interface CreateMarketingLeadInput {
  campaignId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  source: MarketingLeadSource;
  consentGranted: boolean;
  consentTimestamp?: string;
  propertyInterest?: string;
  notes?: string;
}

export interface ListMarketingLeadsQuery {
  campaignId?: string;
  source?: MarketingLeadSource;
  status?: MarketingLeadStatus;
  search?: string;
}

interface StoredLeadMetadata {
  campaignId: string;
  customerName: string;
  customerEmail: string;
  normalizedEmail: string;
  customerPhone?: string;
  source: MarketingLeadSource;
  status: MarketingLeadStatus;
  consentGranted: true;
  consentTimestamp: string;
  propertyInterest?: string;
  notes?: string;
  generatedDate: string;
}

const VALID_SOURCES = new Set<string>(Object.keys(LEAD_SOURCE_LABELS));
const VALID_STATUSES = new Set<string>(['NEW', 'CONTACTED', 'CONVERTED', 'CLOSED']);

function parseLeadMetadata(log: Pick<AuditLog, 'metadata' | 'createdAt'>): StoredLeadMetadata | null {
  if (!log.metadata || typeof log.metadata !== 'object' || Array.isArray(log.metadata)) {
    return null;
  }
  const m = log.metadata as Record<string, unknown>;
  const campaignId = typeof m.campaignId === 'string' ? m.campaignId.trim() : '';
  const customerName = typeof m.customerName === 'string' ? m.customerName.trim() : '';
  const customerEmail = typeof m.customerEmail === 'string' ? m.customerEmail.trim() : '';
  const source =
    typeof m.source === 'string' && VALID_SOURCES.has(m.source)
      ? (m.source as MarketingLeadSource)
      : null;
  const status =
    typeof m.status === 'string' && VALID_STATUSES.has(m.status)
      ? (m.status as MarketingLeadStatus)
      : 'NEW';
  const consentGranted = m.consentGranted === true;

  if (!campaignId || !customerName || !customerEmail || !source || !consentGranted) {
    return null;
  }

  return {
    campaignId,
    customerName,
    customerEmail,
    normalizedEmail:
      typeof m.normalizedEmail === 'string'
        ? m.normalizedEmail.trim().toLowerCase()
        : customerEmail.toLowerCase(),
    customerPhone:
      typeof m.customerPhone === 'string' && m.customerPhone.trim()
        ? m.customerPhone.trim()
        : undefined,
    source,
    status,
    consentGranted: true,
    consentTimestamp:
      typeof m.consentTimestamp === 'string' && m.consentTimestamp.trim()
        ? m.consentTimestamp.trim()
        : log.createdAt.toISOString(),
    propertyInterest:
      typeof m.propertyInterest === 'string' && m.propertyInterest.trim()
        ? m.propertyInterest.trim()
        : undefined,
    notes:
      typeof m.notes === 'string' && m.notes.trim() ? m.notes.trim() : undefined,
    generatedDate:
      typeof m.generatedDate === 'string' && m.generatedDate.trim()
        ? m.generatedDate.trim()
        : log.createdAt.toISOString().slice(0, 10),
  };
}

function mapLeadDto(
  log: AuditLog,
  meta: StoredLeadMetadata,
  campaignMap: Map<string, { id: string; name: string; status: CampaignStatus }>,
) {
  const campaign = campaignMap.get(meta.campaignId);
  return {
    id: log.id,
    campaignId: meta.campaignId,
    campaignName: campaign?.name ?? 'Unknown Campaign',
    campaignStatus: campaign?.status ?? CampaignStatus.ACTIVE,
    customerName: meta.customerName,
    customerEmail: meta.customerEmail,
    customerPhone: meta.customerPhone ?? null,
    source: meta.source,
    sourceLabel: LEAD_SOURCE_LABELS[meta.source],
    status: meta.status,
    consentGranted: true,
    consentTimestamp: meta.consentTimestamp,
    propertyInterest: meta.propertyInterest ?? null,
    notes: meta.notes ?? null,
    generatedDate: meta.generatedDate,
    createdAt: log.createdAt.toISOString(),
    updatedAt: log.createdAt.toISOString(),
  };
}

function computeSummaryFromRecords(
  records: Array<{ meta: StoredLeadMetadata }>,
  campaigns: Array<{ id: string; name: string; status: CampaignStatus }>,
) {
  const totalLeads = records.length;
  const byStatus: Record<MarketingLeadStatus, number> = {
    NEW: 0,
    CONTACTED: 0,
    CONVERTED: 0,
    CLOSED: 0,
  };

  const campaignCounts = new Map<
    string,
    { leadCount: number; convertedCount: number }
  >();
  const sourceCounts = new Map<
    MarketingLeadSource,
    { leadCount: number; convertedCount: number }
  >();

  for (const source of Object.keys(LEAD_SOURCE_LABELS) as MarketingLeadSource[]) {
    sourceCounts.set(source, { leadCount: 0, convertedCount: 0 });
  }

  for (const { meta } of records) {
    byStatus[meta.status] += 1;

    const campStats = campaignCounts.get(meta.campaignId) ?? {
      leadCount: 0,
      convertedCount: 0,
    };
    campStats.leadCount += 1;
    if (meta.status === 'CONVERTED') campStats.convertedCount += 1;
    campaignCounts.set(meta.campaignId, campStats);

    const srcStats = sourceCounts.get(meta.source) ?? {
      leadCount: 0,
      convertedCount: 0,
    };
    srcStats.leadCount += 1;
    if (meta.status === 'CONVERTED') srcStats.convertedCount += 1;
    sourceCounts.set(meta.source, srcStats);
  }

  const conversionRatePercent =
    totalLeads > 0
      ? Number(((byStatus.CONVERTED / totalLeads) * 100).toFixed(2))
      : 0;

  const byCampaign = campaigns.map((campaign) => {
    const stats = campaignCounts.get(campaign.id) ?? {
      leadCount: 0,
      convertedCount: 0,
    };
    return {
      campaignId: campaign.id,
      campaignName: campaign.name,
      campaignStatus: campaign.status,
      leadCount: stats.leadCount,
      convertedCount: stats.convertedCount,
      conversionRatePercent:
        stats.leadCount > 0
          ? Number(((stats.convertedCount / stats.leadCount) * 100).toFixed(2))
          : 0,
    };
  });

  const bySource = (Object.keys(LEAD_SOURCE_LABELS) as MarketingLeadSource[]).map(
    (source) => {
      const stats = sourceCounts.get(source)!;
      return {
        source,
        label: LEAD_SOURCE_LABELS[source],
        leadCount: stats.leadCount,
        convertedCount: stats.convertedCount,
      };
    },
  );

  return {
    totalLeads,
    byStatus,
    conversionRatePercent,
    byCampaign,
    bySource,
  };
}

export const marketingLeadService = {
  async listLeads(query: ListMarketingLeadsQuery = {}) {
    const [logs, campaigns] = await Promise.all([
      prisma.auditLog.findMany({
        where: {
          entityType: MARKETING_LEAD_ENTITY_TYPE,
          action: MARKETING_LEAD_ACTION,
        },
        orderBy: [{ createdAt: 'desc' }],
      }),
      prisma.marketingCampaign.findMany({
        select: { id: true, name: true, status: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const campaignMap = new Map(campaigns.map((c) => [c.id, c]));

    const parsed: Array<{ log: AuditLog; meta: StoredLeadMetadata }> = [];
    for (const log of logs) {
      const meta = parseLeadMetadata(log);
      if (meta) {
        parsed.push({ log, meta });
      }
    }

    const search = query.search?.trim().toLowerCase() ?? '';
    const filtered = parsed.filter(({ meta }) => {
      if (query.campaignId && meta.campaignId !== query.campaignId) return false;
      if (query.source && meta.source !== query.source) return false;
      if (query.status && meta.status !== query.status) return false;
      if (search) {
        const campName = campaignMap.get(meta.campaignId)?.name ?? '';
        const text =
          `${meta.customerName} ${meta.customerEmail} ${campName} ${LEAD_SOURCE_LABELS[meta.source]} ${meta.propertyInterest ?? ''}`.toLowerCase();
        if (!text.includes(search)) return false;
      }
      return true;
    });

    const items = filtered.map(({ log, meta }) => mapLeadDto(log, meta, campaignMap));
    const summary = computeSummaryFromRecords(parsed, campaigns);

    return {
      items,
      count: items.length,
      summary,
    };
  },

  async getLeadSummary() {
    const [logs, campaigns] = await Promise.all([
      prisma.auditLog.findMany({
        where: {
          entityType: MARKETING_LEAD_ENTITY_TYPE,
          action: MARKETING_LEAD_ACTION,
        },
        orderBy: [{ createdAt: 'desc' }],
      }),
      prisma.marketingCampaign.findMany({
        select: { id: true, name: true, status: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const parsed: Array<{ meta: StoredLeadMetadata }> = [];
    for (const log of logs) {
      const meta = parseLeadMetadata(log);
      if (meta) {
        parsed.push({ meta });
      }
    }

    return computeSummaryFromRecords(parsed, campaigns);
  },

  async createLead(
    actorId: string,
    actorRole: UserRole,
    input: CreateMarketingLeadInput,
  ) {
    if (input.consentGranted !== true) {
      throw ApiError.badRequest(
        'Explicit customer consent is required before recording a marketing lead',
      );
    }

    const normalizedEmail = input.customerEmail.trim().toLowerCase();
    const nowIso = new Date().toISOString();

    return prisma.$transaction(async (tx) => {
      const campaign = await tx.marketingCampaign.findUnique({
        where: { id: input.campaignId },
        select: { id: true, name: true, status: true },
      });

      if (!campaign) {
        throw ApiError.notFound('Associated marketing campaign was not found');
      }

      if (campaign.status === CampaignStatus.ARCHIVED) {
        throw ApiError.badRequest(
          'Cannot associate leads with an archived marketing campaign',
        );
      }

      const existingCampaignLeads = await tx.auditLog.findMany({
        where: {
          entityType: MARKETING_LEAD_ENTITY_TYPE,
          action: MARKETING_LEAD_ACTION,
          entityId: campaign.id,
        },
        select: { id: true, metadata: true, createdAt: true },
      });

      const isDuplicate = existingCampaignLeads.some((row) => {
        const meta = parseLeadMetadata(row);
        return meta?.normalizedEmail === normalizedEmail;
      });

      if (isDuplicate) {
        throw ApiError.conflict(
          'A lead for this customer email is already recorded under this campaign',
        );
      }

      const metadata: StoredLeadMetadata = {
        campaignId: campaign.id,
        customerName: input.customerName.trim(),
        customerEmail: input.customerEmail.trim(),
        normalizedEmail,
        ...(input.customerPhone?.trim()
          ? { customerPhone: input.customerPhone.trim() }
          : {}),
        source: input.source,
        status: 'NEW',
        consentGranted: true,
        consentTimestamp: input.consentTimestamp?.trim() || nowIso,
        ...(input.propertyInterest?.trim()
          ? { propertyInterest: input.propertyInterest.trim() }
          : {}),
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
        generatedDate: nowIso.slice(0, 10),
      };

      const createdLog = await tx.auditLog.create({
        data: {
          actorId,
          actorRole,
          action: MARKETING_LEAD_ACTION,
          entityType: MARKETING_LEAD_ENTITY_TYPE,
          entityId: campaign.id,
          metadata: metadata as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.marketingCampaign.update({
        where: { id: campaign.id },
        data: { leadsGenerated: { increment: 1 } },
      });

      const campaignMap = new Map([[campaign.id, campaign]]);
      return mapLeadDto(createdLog, metadata, campaignMap);
    });
  },

  async updateLeadStatus(
    id: string,
    actorId: string,
    actorRole: UserRole,
    nextStatus: MarketingLeadStatus,
  ) {
    const existing = await prisma.auditLog.findUnique({
      where: { id },
    });

    if (
      !existing ||
      existing.entityType !== MARKETING_LEAD_ENTITY_TYPE ||
      existing.action !== MARKETING_LEAD_ACTION
    ) {
      throw ApiError.notFound('Campaign lead record not found');
    }

    const current = parseLeadMetadata(existing);
    if (!current) {
      throw ApiError.notFound('Campaign lead record metadata is invalid');
    }

    if (current.status === nextStatus) {
      throw ApiError.badRequest(`Lead is already in ${nextStatus} status`);
    }

    const allowedNext = VALID_STATUS_TRANSITIONS[current.status];
    if (!allowedNext.includes(nextStatus)) {
      throw ApiError.badRequest(
        `Invalid lead status transition from ${current.status} to ${nextStatus}`,
      );
    }

    const updatedMeta: StoredLeadMetadata = {
      ...current,
      status: nextStatus,
    };

    const [updatedLog, campaign] = await Promise.all([
      prisma.auditLog.update({
        where: { id },
        data: {
          actorId,
          actorRole,
          metadata: updatedMeta as unknown as Prisma.InputJsonValue,
        },
      }),
      prisma.marketingCampaign.findUnique({
        where: { id: updatedMeta.campaignId },
        select: { id: true, name: true, status: true },
      }),
    ]);

    const campaignMap = new Map(campaign ? [[campaign.id, campaign]] : []);
    return mapLeadDto(updatedLog, updatedMeta, campaignMap);
  },
};
