import { z } from 'zod';
import type { MarketingCampaign } from '@/types';

export interface BudgetMetrics {
  allocatedBudget: number;
  spent: number;
  remainingBudget: number;
  utilizationPercent: number;
  clampedPercent: number;
  isNearLimit: boolean;
  status: 'HEALTHY' | 'WARNING' | 'EXCEEDED';
}

export interface TotalBudgetSummary {
  totalAllocated: number;
  totalSpent: number;
  totalRemaining: number;
  overallUtilizationPercent: number;
  warningCampaignCount: number;
}

export const updateBudgetFormSchema = z.object({
  budget: z.coerce
    .number({ invalid_type_error: 'Campaign budget must be a valid number' })
    .finite('Campaign budget must be finite')
    .positive('Campaign budget must be greater than zero')
    .max(999999999999.99, 'Campaign budget exceeds maximum allowed amount'),
  reason: z
    .string()
    .trim()
    .max(500, 'Adjustment reason cannot exceed 500 characters')
    .optional(),
});

export type UpdateBudgetFormValues = z.infer<typeof updateBudgetFormSchema>;

export function calculateBudgetMetrics(
  budget: number,
  spent: number,
): BudgetMetrics {
  const safeBudget = Number.isFinite(budget) && budget > 0 ? budget : 0;
  const safeSpent = Number.isFinite(spent) && spent > 0 ? spent : 0;
  const remainingBudget = Math.max(
    0,
    Number((safeBudget - safeSpent).toFixed(2)),
  );
  const utilizationPercent =
    safeBudget > 0
      ? Number(((safeSpent / safeBudget) * 100).toFixed(2))
      : 0;
  const clampedPercent = Math.min(100, Math.max(0, utilizationPercent));
  const isNearLimit = utilizationPercent >= 80;
  const status =
    utilizationPercent >= 100
      ? 'EXCEEDED'
      : isNearLimit
        ? 'WARNING'
        : 'HEALTHY';

  return {
    allocatedBudget: safeBudget,
    spent: safeSpent,
    remainingBudget,
    utilizationPercent,
    clampedPercent,
    isNearLimit,
    status,
  };
}

export function computeTotalBudgetSummary(
  campaigns: MarketingCampaign[],
): TotalBudgetSummary {
  const totalAllocated = campaigns.reduce((sum, c) => sum + Math.max(0, c.budget), 0);
  const totalSpent = campaigns.reduce((sum, c) => sum + Math.max(0, c.spent), 0);
  const totalRemaining = Math.max(0, Number((totalAllocated - totalSpent).toFixed(2)));
  const overallUtilizationPercent =
    totalAllocated > 0
      ? Number(((totalSpent / totalAllocated) * 100).toFixed(2))
      : 0;
  const warningCampaignCount = campaigns.filter(
    (c) => calculateBudgetMetrics(c.budget, c.spent).isNearLimit,
  ).length;

  return {
    totalAllocated,
    totalSpent,
    totalRemaining,
    overallUtilizationPercent,
    warningCampaignCount,
  };
}
