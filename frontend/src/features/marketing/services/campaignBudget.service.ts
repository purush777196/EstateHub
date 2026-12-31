import { backendApiClient, ENV_CONFIG, type ApiResponse } from '@/services/apiClient';
import {
  calculateBudgetMetrics,
  updateBudgetFormSchema,
  type UpdateBudgetFormValues,
} from '@/features/marketing/utils/budgetUtils';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

export interface BudgetAdjustmentEntry {
  id: string;
  previousBudget: number;
  newBudget: number;
  reason: string;
  adjustedBy: string;
  adjustedAt: string;
}

export interface CampaignBudgetDto {
  campaignId: string;
  campaignName: string;
  campaignStatus: string;
  allocatedBudget: number;
  spent: number;
  remainingBudget: number;
  utilizationPercent: number;
  warningThresholdReached: boolean;
  adjustmentHistory: BudgetAdjustmentEntry[];
  updatedAt: string;
}

const BUDGET_HISTORY_PREFIX = 'estatehub-campaign-budget-history-';

function readStoredHistory(campaignId: string): BudgetAdjustmentEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${BUDGET_HISTORY_PREFIX}${campaignId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BudgetAdjustmentEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredHistory(campaignId: string, entries: BudgetAdjustmentEntry[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${BUDGET_HISTORY_PREFIX}${campaignId}`,
      JSON.stringify(entries),
    );
  } catch {
    // Ignore storage quota issues
  }
}

export const campaignBudgetService = {
  async getCampaignBudget(
    campaignId: string,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<CampaignBudgetDto>> {
    if (!useMock) {
      return backendApiClient.get<CampaignBudgetDto>(
        `/marketing/campaigns/${campaignId}/budget`,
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

    const campaign = usePropertyStore
      .getState()
      .campaigns.find((c) => c.id === campaignId);

    if (!campaign) {
      return {
        success: false,
        statusCode: 404,
        error: 'Marketing campaign not found.',
        source: 'MOCK',
      };
    }

    const metrics = calculateBudgetMetrics(campaign.budget, campaign.spent);
    const storedHistory = readStoredHistory(campaign.id);
    const history: BudgetAdjustmentEntry[] =
      storedHistory.length > 0
        ? storedHistory
        : [
            {
              id: `init-${campaign.id}`,
              previousBudget: 0,
              newBudget: campaign.budget,
              reason: 'Initial campaign budget allocation',
              adjustedBy: user?.name ?? 'Marketing Manager',
              adjustedAt: `${campaign.startDate}T09:00:00.000Z`,
            },
          ];

    return {
      success: true,
      data: {
        campaignId: campaign.id,
        campaignName: campaign.name,
        campaignStatus: campaign.status,
        allocatedBudget: metrics.allocatedBudget,
        spent: metrics.spent,
        remainingBudget: metrics.remainingBudget,
        utilizationPercent: metrics.utilizationPercent,
        warningThresholdReached: metrics.isNearLimit,
        adjustmentHistory: history,
        updatedAt: history[0]?.adjustedAt ?? `${campaign.startDate}T09:00:00.000Z`,
      },
      source: 'MOCK',
    };
  },

  async updateCampaignBudget(
    campaignId: string,
    values: UpdateBudgetFormValues,
    useMock = ENV_CONFIG.useMockApi,
  ): Promise<ApiResponse<CampaignBudgetDto>> {
    const parsed = updateBudgetFormSchema.safeParse(values);
    if (!parsed.success) {
      return {
        success: false,
        statusCode: 400,
        error: parsed.error.issues[0]?.message ?? 'Invalid budget input',
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
        source: useMock ? 'MOCK' : 'API',
      };
    }

    if (!useMock) {
      return backendApiClient.patch<CampaignBudgetDto>(
        `/marketing/campaigns/${campaignId}/budget`,
        parsed.data,
        { bypassMockGuard: true },
      );
    }

    const user = useAuthStore.getState().currentUser;
    if (!user) {
      return {
        success: false,
        statusCode: 401,
        error: 'Authentication required to adjust campaign budgets.',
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

    const store = usePropertyStore.getState();
    const existing = store.campaigns.find((c) => c.id === campaignId);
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
        error: `Budget cannot be adjusted for ${existing.status} campaigns.`,
        source: 'MOCK',
      };
    }

    if (parsed.data.budget < existing.spent) {
      return {
        success: false,
        statusCode: 400,
        error: `Budget cannot be lower than existing campaign expenditure (INR ${existing.spent.toLocaleString('en-IN')}).`,
        source: 'MOCK',
      };
    }

    const previousBudget = existing.budget;
    usePropertyStore.setState((s) => ({
      campaigns: s.campaigns.map((c) =>
        c.id === campaignId ? { ...c, budget: parsed.data.budget } : c,
      ),
    }));

    const priorHistory = readStoredHistory(campaignId);
    const baseline =
      priorHistory.length > 0
        ? priorHistory
        : [
            {
              id: `init-${existing.id}`,
              previousBudget: 0,
              newBudget: previousBudget,
              reason: 'Initial campaign budget allocation',
              adjustedBy: user.name,
              adjustedAt: `${existing.startDate}T09:00:00.000Z`,
            },
          ];

    const newEntry: BudgetAdjustmentEntry = {
      id: `adj-${Date.now()}`,
      previousBudget,
      newBudget: parsed.data.budget,
      reason: parsed.data.reason?.trim() || 'Campaign budget allocation updated',
      adjustedBy: user.name,
      adjustedAt: new Date().toISOString(),
    };
    writeStoredHistory(campaignId, [newEntry, ...baseline]);

    return this.getCampaignBudget(campaignId, true);
  },
};
