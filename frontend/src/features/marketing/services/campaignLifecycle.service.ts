import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

export type CampaignLifecycleStatus = MarketingCampaign['status'];

export const VALID_CAMPAIGN_TRANSITIONS: Record<
  CampaignLifecycleStatus,
  CampaignLifecycleStatus[]
> = {
  DRAFT: ['ACTIVE', 'ARCHIVED'],
  ACTIVE: ['PAUSED', 'COMPLETED', 'ARCHIVED'],
  PAUSED: ['ACTIVE', 'COMPLETED', 'ARCHIVED'],
  COMPLETED: ['ARCHIVED'],
  ARCHIVED: [],
};

export function canTransitionCampaignStatus(
  from: CampaignLifecycleStatus,
  to: CampaignLifecycleStatus,
): boolean {
  return VALID_CAMPAIGN_TRANSITIONS[from]?.includes(to) ?? false;
}

export const updateCampaignFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'Campaign name must be at least 3 characters')
      .max(180, 'Campaign name cannot exceed 180 characters'),
    description: z
      .string()
      .trim()
      .min(10, 'Campaign description must be at least 10 characters')
      .max(2000, 'Campaign description cannot exceed 2000 characters'),
    objective: z.enum([
      'LEAD_GENERATION',
      'BRAND_AWARENESS',
      'LUXURY_SHOWCASE',
      'PROJECT_LAUNCH',
      'CONVERSION',
    ]),
    targetAudience: z
      .string()
      .trim()
      .min(3, 'Target audience is required')
      .max(200),
    targetCity: z
      .string()
      .trim()
      .min(2, 'Target city is required')
      .max(100),
    channel: z.enum(['SEARCH', 'SOCIAL', 'EMAIL', 'FEATURED_BANNER']),
    startDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
    endDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD'),
    budget: z.coerce
      .number({ invalid_type_error: 'Campaign budget must be a valid number' })
      .finite('Campaign budget must be finite')
      .positive('Campaign budget must be greater than zero')
      .max(999999999999.99),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Campaign end date must be on or after the start date',
    path: ['endDate'],
  });

export type UpdateCampaignFormValues = z.infer<typeof updateCampaignFormSchema>;

export const campaignLifecycleService = {
  async updateCampaign(
    campaignId: string,
    values: UpdateCampaignFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingCampaign>> {
    const parsed = updateCampaignFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid campaign edit input',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.patch<MarketingCampaign>(
        `/marketing/campaigns/${campaignId}`,
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const user = useAuthStore.getState().currentUser;
    if (!user) {
      return {
        success: false,
        statusCode: 401,
        error: 'Authentication required to edit campaigns.',
        source: 'MOCK',
      };
    }
    if (user.role !== 'MARKETING_MANAGER' && user.role !== 'SUPER_ADMIN') {
      return {
        success: false,
        statusCode: 403,
        error: 'Marketing manager authorization is required.',
        source: 'MOCK',
      };
    }

    const campaigns = usePropertyStore.getState().campaigns;
    const existing = campaigns.find((c) => c.id === campaignId);
    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Marketing campaign not found.',
        source: 'MOCK',
      };
    }

    if (existing.status === 'COMPLETED' || existing.status === 'ARCHIVED') {
      return {
        success: false,
        statusCode: 400,
        error: `Campaigns with status ${existing.status} cannot be edited.`,
        source: 'MOCK',
      };
    }

    const updated: MarketingCampaign = {
      ...existing,
      ...parsed.data,
    };

    usePropertyStore.setState((s) => ({
      campaigns: s.campaigns.map((c) => (c.id === campaignId ? updated : c)),
    }));

    return {
      success: true,
      statusCode: 200,
      message: `Campaign "${updated.name}" updated.`,
      data: updated,
      source: 'MOCK',
    };
  },

  async transitionStatus(
    campaignId: string,
    nextStatus: CampaignLifecycleStatus,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingCampaign>> {
    if (!useMock) {
      return backendApiClient.patch<MarketingCampaign>(
        `/marketing/campaigns/${campaignId}/status`,
        { status: nextStatus },
        { bypassMockGuard: true },
      );
    }

    const user = useAuthStore.getState().currentUser;
    if (!user) {
      return {
        success: false,
        statusCode: 401,
        error: 'Authentication required to update campaign status.',
        source: 'MOCK',
      };
    }
    if (user.role !== 'MARKETING_MANAGER' && user.role !== 'SUPER_ADMIN') {
      return {
        success: false,
        statusCode: 403,
        error: 'Marketing manager authorization is required.',
        source: 'MOCK',
      };
    }

    const existing = usePropertyStore
      .getState()
      .campaigns.find((c) => c.id === campaignId);

    if (!existing) {
      return {
        success: false,
        statusCode: 404,
        error: 'Marketing campaign not found.',
        source: 'MOCK',
      };
    }

    if (!canTransitionCampaignStatus(existing.status, nextStatus)) {
      return {
        success: false,
        statusCode: 400,
        error: `Invalid campaign status transition from ${existing.status} to ${nextStatus}.`,
        source: 'MOCK',
      };
    }

    const updated: MarketingCampaign = {
      ...existing,
      status: nextStatus,
    };

    usePropertyStore.setState((s) => ({
      campaigns: s.campaigns.map((c) => (c.id === campaignId ? updated : c)),
    }));

    return {
      success: true,
      statusCode: 200,
      message: `Campaign "${updated.name}" marked as ${nextStatus}.`,
      data: updated,
      source: 'MOCK',
    };
  },
};
