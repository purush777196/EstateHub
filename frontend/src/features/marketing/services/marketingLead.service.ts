import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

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

export const LEAD_SOURCE_OPTIONS: Array<{
  value: MarketingLeadSource;
  label: string;
}> = (Object.keys(LEAD_SOURCE_LABELS) as MarketingLeadSource[]).map((value) => ({
  value,
  label: LEAD_SOURCE_LABELS[value],
}));

export const VALID_LEAD_TRANSITIONS: Record<
  MarketingLeadStatus,
  MarketingLeadStatus[]
> = {
  NEW: ['CONTACTED', 'CONVERTED', 'CLOSED'],
  CONTACTED: ['CONVERTED', 'CLOSED'],
  CONVERTED: ['CLOSED'],
  CLOSED: [],
};

export interface MarketingLeadRecord {
  id: string;
  campaignId: string;
  campaignName: string;
  campaignStatus: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  source: MarketingLeadSource;
  sourceLabel: string;
  status: MarketingLeadStatus;
  consentGranted: boolean;
  consentTimestamp: string;
  propertyInterest: string | null;
  notes: string | null;
  generatedDate: string;
  createdAt: string;
}

export interface CampaignLeadCountItem {
  campaignId: string;
  campaignName: string;
  campaignStatus: string;
  leadCount: number;
  convertedCount: number;
  conversionRatePercent: number;
}

export interface LeadSourceCountItem {
  source: MarketingLeadSource;
  label: string;
  leadCount: number;
  convertedCount: number;
}

export interface MarketingLeadSummary {
  totalLeads: number;
  byStatus: Record<MarketingLeadStatus, number>;
  conversionRatePercent: number;
  byCampaign: CampaignLeadCountItem[];
  bySource: LeadSourceCountItem[];
}

export interface MarketingLeadsPayload {
  items: MarketingLeadRecord[];
  count: number;
  summary: MarketingLeadSummary;
}

export const createMarketingLeadSchema = z.object({
  campaignId: z.string().trim().min(1, 'Select an associated campaign'),
  customerName: z
    .string()
    .trim()
    .min(2, 'Customer name must be at least 2 characters')
    .max(120),
  customerEmail: z
    .string()
    .trim()
    .email('Enter a valid customer email address')
    .max(180),
  customerPhone: z
    .string()
    .trim()
    .regex(/^[+\d\s-]{7,20}$/, 'Enter a valid phone number')
    .optional()
    .or(z.literal('')),
  source: z.enum([
    'SEARCH_ADS',
    'SOCIAL_MEDIA',
    'EMAIL_CAMPAIGN',
    'FEATURED_BANNER',
    'ORGANIC_PORTAL',
    'REFERRAL',
  ]),
  consentGranted: z.literal(true, {
    errorMap: () => ({
      message: 'Explicit customer consent is required before recording a lead',
    }),
  }),
  propertyInterest: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(400).optional(),
});

export type CreateMarketingLeadValues = z.infer<typeof createMarketingLeadSchema>;

const STORAGE_KEY = 'estatehub_marketing_campaign_leads_v1';

interface StoredLeadEntry {
  id: string;
  campaignId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  source: MarketingLeadSource;
  status: MarketingLeadStatus;
  consentGranted: true;
  consentTimestamp: string;
  propertyInterest: string | null;
  notes: string | null;
  generatedDate: string;
  createdAt: string;
}

function offsetIsoDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function seedInitialLeads(campaigns: MarketingCampaign[]): StoredLeadEntry[] {
  const first = campaigns[0];
  const second = campaigns[1] ?? first;
  if (!first) return [];

  return [
    {
      id: 'mlead-seed-1',
      campaignId: first.id,
      customerName: 'Ananya Sharma',
      customerEmail: 'ananya.sharma@consent.demo',
      customerPhone: '+91 9876543210',
      source: 'FEATURED_BANNER',
      status: 'CONVERTED',
      consentGranted: true,
      consentTimestamp: '2026-12-28T09:30:00.000Z',
      propertyInterest: 'Jubilee Hills Luxury Villa',
      notes: 'Scheduled site visit & booked unit.',
      generatedDate: offsetIsoDays(-3),
      createdAt: '2026-12-28T09:30:00.000Z',
    },
    {
      id: 'mlead-seed-2',
      campaignId: first.id,
      customerName: 'Karthik Reddy',
      customerEmail: 'karthik.reddy@consent.demo',
      customerPhone: '+91 9848011223',
      source: 'SEARCH_ADS',
      status: 'CONTACTED',
      consentGranted: true,
      consentTimestamp: '2026-12-29T11:15:00.000Z',
      propertyInterest: 'West Hyderabad 4BHK',
      notes: 'Brochure shared over WhatsApp.',
      generatedDate: offsetIsoDays(-2),
      createdAt: '2026-12-29T11:15:00.000Z',
    },
    {
      id: 'mlead-seed-3',
      campaignId: second.id,
      customerName: 'Meera Nair',
      customerEmail: 'meera.nair@consent.demo',
      customerPhone: null,
      source: 'SOCIAL_MEDIA',
      status: 'NEW',
      consentGranted: true,
      consentTimestamp: '2026-12-30T14:20:00.000Z',
      propertyInterest: 'Whitefield Smart 3BHK',
      notes: 'Requested callback for weekend tour.',
      generatedDate: offsetIsoDays(-1),
      createdAt: '2026-12-30T14:20:00.000Z',
    },
    {
      id: 'mlead-seed-4',
      campaignId: second.id,
      customerName: 'Rohan Deshmukh',
      customerEmail: 'rohan.d@consent.demo',
      customerPhone: null,
      source: 'EMAIL_CAMPAIGN',
      status: 'CLOSED',
      consentGranted: true,
      consentTimestamp: '2026-12-26T16:00:00.000Z',
      propertyInterest: 'Amaravati Plot Phase II',
      notes: 'Deferred purchase to next quarter.',
      generatedDate: offsetIsoDays(-5),
      createdAt: '2026-12-26T16:00:00.000Z',
    },
  ];
}

function readStoredLeads(): StoredLeadEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as StoredLeadEntry[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read failures.
  }

  const seeded = seedInitialLeads(usePropertyStore.getState().campaigns);
  writeStoredLeads(seeded);
  return seeded;
}

function writeStoredLeads(records: StoredLeadEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage write failures.
  }
}

function buildLeadSummary(
  entries: StoredLeadEntry[],
  campaigns: MarketingCampaign[],
): MarketingLeadSummary {
  const totalLeads = entries.length;
  const byStatus: Record<MarketingLeadStatus, number> = {
    NEW: 0,
    CONTACTED: 0,
    CONVERTED: 0,
    CLOSED: 0,
  };

  const campMap = new Map<string, { leadCount: number; convertedCount: number }>();
  const srcMap = new Map<
    MarketingLeadSource,
    { leadCount: number; convertedCount: number }
  >();

  for (const src of Object.keys(LEAD_SOURCE_LABELS) as MarketingLeadSource[]) {
    srcMap.set(src, { leadCount: 0, convertedCount: 0 });
  }

  for (const entry of entries) {
    byStatus[entry.status] += 1;

    const c = campMap.get(entry.campaignId) ?? { leadCount: 0, convertedCount: 0 };
    c.leadCount += 1;
    if (entry.status === 'CONVERTED') c.convertedCount += 1;
    campMap.set(entry.campaignId, c);

    const s = srcMap.get(entry.source) ?? { leadCount: 0, convertedCount: 0 };
    s.leadCount += 1;
    if (entry.status === 'CONVERTED') s.convertedCount += 1;
    srcMap.set(entry.source, s);
  }

  const conversionRatePercent =
    totalLeads > 0
      ? Number(((byStatus.CONVERTED / totalLeads) * 100).toFixed(2))
      : 0;

  const byCampaign = campaigns.map((campaign) => {
    const stats = campMap.get(campaign.id) ?? { leadCount: 0, convertedCount: 0 };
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
      const stats = srcMap.get(source)!;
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

function mapEntryToRecord(
  entry: StoredLeadEntry,
  campaignMap: Map<string, MarketingCampaign>,
): MarketingLeadRecord {
  const campaign = campaignMap.get(entry.campaignId);
  return {
    ...entry,
    campaignName: campaign?.name ?? 'Unknown Campaign',
    campaignStatus: campaign?.status ?? 'ACTIVE',
    sourceLabel: LEAD_SOURCE_LABELS[entry.source],
  };
}

export const marketingLeadService = {
  async listLeads(
    params: {
      campaignId?: string;
      source?: MarketingLeadSource;
      status?: MarketingLeadStatus;
      search?: string;
    } = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingLeadsPayload>> {
    if (!useMock) {
      const qs = new URLSearchParams();
      if (params.campaignId) qs.set('campaignId', params.campaignId);
      if (params.source) qs.set('source', params.source);
      if (params.status) qs.set('status', params.status);
      if (params.search?.trim()) qs.set('search', params.search.trim());
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      return backendApiClient.get<MarketingLeadsPayload>(
        `/marketing/leads${querySuffix}`,
        { bypassMockGuard: true },
      );
    }

    const campaigns = usePropertyStore.getState().campaigns;
    const campaignMap = new Map(campaigns.map((c) => [c.id, c]));
    const allEntries = readStoredLeads();
    const search = params.search?.trim().toLowerCase() ?? '';

    const filtered = allEntries
      .filter((entry) => {
        if (params.campaignId && entry.campaignId !== params.campaignId) return false;
        if (params.source && entry.source !== params.source) return false;
        if (params.status && entry.status !== params.status) return false;
        if (search) {
          const campName = campaignMap.get(entry.campaignId)?.name ?? '';
          const text =
            `${entry.customerName} ${entry.customerEmail} ${campName} ${LEAD_SOURCE_LABELS[entry.source]} ${entry.propertyInterest ?? ''}`.toLowerCase();
          if (!text.includes(search)) return false;
        }
        return true;
      })
      .map((entry) => mapEntryToRecord(entry, campaignMap));

    return {
      success: true,
      message: 'Campaign leads fetched',
      data: {
        items: filtered,
        count: filtered.length,
        summary: buildLeadSummary(allEntries, campaigns),
      },
      source: 'MOCK',
    };
  },

  async getLeadSummary(
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingLeadSummary>> {
    if (!useMock) {
      return backendApiClient.get<MarketingLeadSummary>(
        '/marketing/leads/summary',
        { bypassMockGuard: true },
      );
    }

    const campaigns = usePropertyStore.getState().campaigns;
    const entries = readStoredLeads();
    return {
      success: true,
      message: 'Campaign lead summary fetched',
      data: buildLeadSummary(entries, campaigns),
      source: 'MOCK',
    };
  },

  async createLead(
    values: CreateMarketingLeadValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingLeadRecord>> {
    const parsed = createMarketingLeadSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid lead record details',
        source: 'MOCK',
      };
    }

    const payload = {
      ...parsed.data,
      customerPhone: parsed.data.customerPhone?.trim() || undefined,
    };

    if (!useMock) {
      return backendApiClient.post<MarketingLeadRecord>(
        '/marketing/leads',
        payload,
        { bypassMockGuard: true },
      );
    }

    const store = usePropertyStore.getState();
    const campaign = store.campaigns.find((c) => c.id === payload.campaignId);
    if (!campaign) {
      return {
        success: false,
        statusCode: 404,
        error: 'Selected campaign was not found',
        source: 'MOCK',
      };
    }
    if (campaign.status === 'ARCHIVED') {
      return {
        success: false,
        statusCode: 400,
        error: 'Cannot record leads against an archived campaign',
        source: 'MOCK',
      };
    }

    const existing = readStoredLeads();
    const normalizedEmail = payload.customerEmail.trim().toLowerCase();
    const duplicate = existing.some(
      (item) =>
        item.campaignId === campaign.id &&
        item.customerEmail.trim().toLowerCase() === normalizedEmail,
    );

    if (duplicate) {
      return {
        success: false,
        statusCode: 409,
        error: 'A lead for this customer email is already recorded under this campaign',
        source: 'MOCK',
      };
    }

    const nowIso = new Date().toISOString();
    const createdEntry: StoredLeadEntry = {
      id: `mlead-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      campaignId: campaign.id,
      customerName: payload.customerName,
      customerEmail: payload.customerEmail,
      customerPhone: payload.customerPhone ?? null,
      source: payload.source,
      status: 'NEW',
      consentGranted: true,
      consentTimestamp: nowIso,
      propertyInterest: payload.propertyInterest?.trim() || null,
      notes: payload.notes?.trim() || null,
      generatedDate: nowIso.slice(0, 10),
      createdAt: nowIso,
    };

    writeStoredLeads([createdEntry, ...existing]);
    usePropertyStore.setState((state) => ({
      campaigns: state.campaigns.map((c) =>
        c.id === campaign.id ? { ...c, leadsGenerated: c.leadsGenerated + 1 } : c,
      ),
    }));

    return {
      success: true,
      message: 'Campaign lead recorded successfully',
      data: mapEntryToRecord(createdEntry, new Map([[campaign.id, campaign]])),
      source: 'MOCK',
    };
  },

  async updateLeadStatus(
    id: string,
    nextStatus: MarketingLeadStatus,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingLeadRecord>> {
    if (!useMock) {
      return backendApiClient.patch<MarketingLeadRecord>(
        `/marketing/leads/${encodeURIComponent(id)}/status`,
        { status: nextStatus },
        { bypassMockGuard: true },
      );
    }

    const entries = readStoredLeads();
    const target = entries.find((e) => e.id === id);
    if (!target) {
      return {
        success: false,
        statusCode: 404,
        error: 'Campaign lead not found',
        source: 'MOCK',
      };
    }

    const allowed = VALID_LEAD_TRANSITIONS[target.status];
    if (!allowed.includes(nextStatus)) {
      return {
        success: false,
        statusCode: 400,
        error: `Cannot transition lead from ${target.status} to ${nextStatus}`,
        source: 'MOCK',
      };
    }

    const updated: StoredLeadEntry = { ...target, status: nextStatus };
    writeStoredLeads(entries.map((e) => (e.id === id ? updated : e)));

    const campaignMap = new Map(
      usePropertyStore.getState().campaigns.map((c) => [c.id, c]),
    );
    return {
      success: true,
      message: `Lead status updated to ${nextStatus}`,
      data: mapEntryToRecord(updated, campaignMap),
      source: 'MOCK',
    };
  },
};
