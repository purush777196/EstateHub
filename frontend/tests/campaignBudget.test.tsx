import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignsPage } from '@/features/marketing/pages/MarketingDashboardPages';
import { campaignBudgetService } from '@/features/marketing/services/campaignBudget.service';
import {
  calculateBudgetMetrics,
  computeTotalBudgetSummary,
} from '@/features/marketing/utils/budgetUtils';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

const SAMPLE_CAMPAIGNS: MarketingCampaign[] = [
  {
    id: 'camp-b-1',
    name: 'Bengaluru Tech Corridor Ads',
    description: 'High-intent IT corridor rental and apartment drive.',
    objective: 'LEAD_GENERATION',
    channel: 'SEARCH',
    targetAudience: 'IT Park Rental Seekers',
    targetCity: 'Bengaluru',
    budget: 200000,
    spent: 170000,
    impressions: 24000,
    clicks: 980,
    leadsGenerated: 82,
    status: 'ACTIVE',
    startDate: '2027-01-01',
    endDate: '2027-03-31',
    featuredPropertyIds: [],
  },
  {
    id: 'camp-b-2',
    name: 'Amaravati Plot Showcase',
    description: 'Plot investment campaign for capital corridor.',
    objective: 'BRAND_AWARENESS',
    channel: 'SOCIAL',
    targetAudience: 'Capital Corridor Plot Investors',
    targetCity: 'Amaravati',
    budget: 100000,
    spent: 20000,
    impressions: 12000,
    clicks: 300,
    leadsGenerated: 20,
    status: 'PAUSED',
    startDate: '2027-01-05',
    endDate: '2027-02-28',
    featuredPropertyIds: [],
  },
];

describe('PR 093 – Campaign Budget Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ campaigns: SAMPLE_CAMPAIGNS });
  });

  it('computes budget metrics, total summary, and 80% utilization warning accurately', () => {
    const metrics = calculateBudgetMetrics(200000, 170000);
    expect(metrics).toMatchObject({
      allocatedBudget: 200000,
      spent: 170000,
      remainingBudget: 30000,
      utilizationPercent: 85,
      isNearLimit: true,
      status: 'WARNING',
    });

    const summary = computeTotalBudgetSummary(SAMPLE_CAMPAIGNS);
    expect(summary).toMatchObject({
      totalAllocated: 300000,
      totalSpent: 190000,
      totalRemaining: 110000,
      warningCampaignCount: 1,
    });
  });

  it('renders budget summary, utilization progress bar, 80% warning, blocks budget < spent, and saves budget adjustment history', async () => {
    render(
      <>
        <MarketingCampaignsPage />
        <Toaster />
      </>,
    );

    expect(
      await screen.findByTestId('total-allocated-budget'),
    ).toHaveTextContent(/3 Lakh/i);
    expect(screen.getByTestId('total-spent-budget')).toHaveTextContent(/1\.9 Lakh/i);
    expect(screen.getByTestId('total-remaining-budget')).toHaveTextContent(/1\.1 Lakh/i);

    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '85',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/80%\+/i);

    // Open Budget Edit Modal via Edit Budget button
    fireEvent.click(screen.getByRole('button', { name: /Edit Budget/i }));

    expect(
      await screen.findByRole('list', { name: /Budget adjustment history/i }),
    ).toBeInTheDocument();

    // Prevent budget below existing expenditure (170000)
    fireEvent.change(screen.getByLabelText(/Allocated Budget \(INR\)/i), {
      target: { value: '150000' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Budget/i }));

    await waitFor(() => {
      const alerts = screen.getAllByRole('alert');
      expect(
        alerts.some((el) =>
          /lower than existing campaign expenditure/i.test(el.textContent ?? ''),
        ),
      ).toBe(true);
    });

    // Increase budget above 80% threshold -> clears 80% warning & updates totals
    fireEvent.change(screen.getByLabelText(/Allocated Budget \(INR\)/i), {
      target: { value: '300000' },
    });
    fireEvent.change(screen.getByLabelText(/Budget Adjustment Reason/i), {
      target: { value: 'Added Q1 search budget' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Budget/i }));

    await waitFor(() => {
      expect(screen.getByTestId('total-allocated-budget')).toHaveTextContent(
        /4 Lakh/i,
      );
    });
    expect(
      usePropertyStore.getState().campaigns[0].budget,
    ).toBe(300000);
  });

  it('calls GET and PATCH /api/marketing/campaigns/:id/budget when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { campaignId: 'camp-b-1', allocatedBudget: 200000 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { campaignId: 'camp-b-1', allocatedBudget: 250000 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await campaignBudgetService.getCampaignBudget('camp-b-1', false);
    await campaignBudgetService.updateCampaignBudget(
      'camp-b-1',
      { budget: 250000, reason: 'Mid-quarter boost' },
      false,
    );

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/marketing/campaigns/camp-b-1/budget'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/marketing/campaigns/camp-b-1/budget'),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
