import { z } from 'zod';
import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

export const CAMPAIGN_OBJECTIVES = [
  { value: 'LEAD_GENERATION', label: 'Lead Generation' },
  { value: 'BRAND_AWARENESS', label: 'Brand Awareness' },
  { value: 'LUXURY_SHOWCASE', label: 'Luxury Showcase' },
  { value: 'PROJECT_LAUNCH', label: 'Project Launch' },
  { value: 'CONVERSION', label: 'Conversion' },
] as const;

export const CAMPAIGN_AUDIENCES = [
  'NRI & Luxury Villa Buyers',
  'Capital Corridor Plot Investors',
  'IT Park Rental Seekers',
  'First-Time Homebuyers',
  'Commercial Enterprise Tenants',
] as const;

export const CAMPAIGN_CHANNELS = [
  { value: 'FEATURED_BANNER', label: 'Featured Banner' },
  { value: 'SEARCH', label: 'Search Ads' },
  { value: 'SOCIAL', label: 'Social Media' },
  { value: 'EMAIL', label: 'Email Campaign' },
] as const;

export const createCampaignFormSchema = z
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
      .max(999999999999.99, 'Campaign budget exceeds maximum limit'),
    featuredPropertyIds: z.array(z.string()).optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Campaign end date must be on or after the start date',
    path: ['endDate'],
  });

export type CreateCampaignFormValues = z.infer<typeof createCampaignFormSchema>;

export interface MarketingCampaignsListPayload {
  items: MarketingCampaign[];
  count: number;
}

export const campaignService = {
  async listCampaigns(
    params: { status?: string; search?: string } = {},
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingCampaignsListPayload>> {
    if (!useMock) {
      const qs = new URLSearchParams();
      if (params.status && params.status !== 'ALL') {
        qs.set('status', params.status);
      }
      if (params.search?.trim()) {
        qs.set('search', params.search.trim());
      }
      const querySuffix = qs.toString() ? `?${qs.toString()}` : '';
      return backendApiClient.get<MarketingCampaignsListPayload>(
        `/marketing/campaigns${querySuffix}`,
        { bypassMockGuard: true },
      );
    }

    const user = useAuthStore.getState().currentUser;
    if (
      user &&
      user.role !== 'MARKETING_MANAGER' &&
      user.role !== 'SUPER_ADMIN'
    ) {
      return {
        success: false,
        statusCode: 403,
        error: 'Marketing manager authorization is required.',
        source: 'MOCK',
      };
    }

    const q = params.search?.trim().toLowerCase() ?? '';
    const items = usePropertyStore.getState().campaigns.filter((c) => {
      if (params.status && params.status !== 'ALL' && c.status !== params.status) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.targetCity.toLowerCase().includes(q) ||
        (c.targetAudience ?? '').toLowerCase().includes(q)
      );
    });

    return {
      success: true,
      data: { items, count: items.length },
      source: 'MOCK',
    };
  },

  async createCampaign(
    values: CreateCampaignFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<MarketingCampaign>> {
    const parsed = createCampaignFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid campaign form input',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.post<MarketingCampaign>(
        '/marketing/campaigns',
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const user = useAuthStore.getState().currentUser;
    if (!user) {
      return {
        success: false,
        statusCode: 401,
        error: 'Authentication required to create marketing campaigns.',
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

    const created = usePropertyStore.getState().createCampaign({
      name: parsed.data.name,
      description: parsed.data.description,
      objective: parsed.data.objective,
      targetAudience: parsed.data.targetAudience,
      targetCity: parsed.data.targetCity,
      channel: parsed.data.channel,
      startDate: parsed.data.startDate,
      endDate: parsed.data.endDate,
      budget: parsed.data.budget,
      status: 'DRAFT',
      featuredPropertyIds: parsed.data.featuredPropertyIds ?? [],
    });

    return {
      success: true,
      statusCode: 201,
      message: `Campaign "${created.name}" saved as Draft.`,
      data: created,
      source: 'MOCK',
    };
  },
};
