import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingAnalyticsPage } from '@/features/marketing/pages/MarketingDashboardPages';
import {
  performanceService,
  safeCostPerLead,
  safeRatePercent,
} from '@/features/marketing/services/performance.service';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

const TEST_CAMPAIGNS: MarketingCampaign[] = [
  {
    id: 'camp-perf-1',
    name: 'Hyderabad Luxury Villa Drive',
    description: 'Search campaign for Jubilee Hills luxury homes.',
    objective: 'LEAD_GENERATION',
    channel: 'SEARCH',
    targetAudience: 'Luxury Villa Buyers',
    targetCity: 'Hyderabad',
    budget: 200000,
    spent: 100000,
    impressions: 10000,
    clicks: 500,
    leadsGenerated: 2,
    status: 'ACTIVE',
    startDate: '2026-12-10',
    endDate: '2027-02-28',
    featuredPropertyIds: [],
  },
  {
    id: 'camp-perf-zero',
    name: 'Upcoming Zero-Spend Draft',
    description: 'Draft campaign with zero impressions and zero leads.',
    objective: 'BRAND_AWARENESS',
    channel: 'SOCIAL',
    targetAudience: 'First-Time Homebuyers',
    targetCity: 'Bengaluru',
    budget: 100000,
    spent: 0,
    impressions: 0,
    clicks: 0,
    leadsGenerated: 0,
    status: 'DRAFT',
    startDate: '2027-01-05',
    endDate: '2027-03-31',
    featuredPropertyIds: [],
  },
];

describe('PR 099 – Campaign Performance Analytics', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ campaigns: TEST_CAMPAIGNS });
  });

  it('safely handles zero denominators for CTR, conversion percentage, and CPL', () => {
    expect(safeRatePercent(500, 10000)).toBe(5);
    expect(safeRatePercent(10, 0)).toBe(0);
    expect(safeCostPerLead(100000, 4)).toBe(25000);
    expect(safeCostPerLead(50000, 0)).toBe(0);
  });

  it('renders KPI metrics, INR CPL/expenditure, trend & comparison charts, filters, and top-performing table', async () => {
    render(
      <MemoryRouter>
        <Toaster />
        <MarketingAnalyticsPage />
      </MemoryRouter>,
    );

    // Seeded marketingLead leads create 4 leads on camp-perf-1 & camp-perf-zero;
    // camp-perf-1 has 10,000 impressions, 500 clicks => CTR 5%, spent Rs. 1.00 Lakh
    expect(await screen.findByTestId('performance-metrics-grid')).toBeInTheDocument();
    expect(screen.getByTestId('perf-ctr')).toHaveTextContent('5%');
    expect(screen.getByTestId('perf-expenditure')).toHaveTextContent(/Rs\./i);
    expect(screen.getByTestId('perf-cpl')).toHaveTextContent(/Rs\./i);

    expect(screen.getByTestId('campaign-trend-charts')).toBeInTheDocument();
    expect(screen.getByText('Campaign Performance Trends')).toBeInTheDocument();
    expect(
      screen.getByText('Campaign-Wise Performance Comparison'),
    ).toBeInTheDocument();

    // Switch daily -> monthly granularity
    fireEvent.click(screen.getByRole('button', { name: /Monthly trends/i }));
    expect(await screen.findByText(/monthly breakdown/i)).toBeInTheDocument();

    // Top-performing table renders both campaigns
    const table = screen.getByRole('table', { name: /Top performing campaigns/i });
    expect(within(table).getByText('Hyderabad Luxury Villa Drive')).toBeInTheDocument();
    expect(within(table).getByText('Upcoming Zero-Spend Draft')).toBeInTheDocument();

    // Filter by specific campaign narrows table & metrics
    fireEvent.change(screen.getByLabelText('Performance campaign filter'), {
      target: { value: 'camp-perf-zero' },
    });

    expect(
      await screen.findByTestId('performance-row-camp-perf-zero'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('performance-row-camp-perf-1'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('perf-ctr')).toHaveTextContent('0%');

    // Reset filter brings back both
    fireEvent.click(screen.getByRole('button', { name: /Reset performance filters/i }));
    expect(
      await screen.findByTestId('performance-row-camp-perf-1'),
    ).toBeInTheDocument();
  });

  it('rejects inverted date range and delegates to backend endpoints when useMock is false', async () => {
    const invalidRes = await performanceService.getPerformanceReport(
      { startDate: '2027-03-10', endDate: '2027-01-01' },
      true,
    );
    expect(invalidRes.success).toBe(false);
    expect(invalidRes.error).toMatch(/End date/i);

    const getSpy = vi.spyOn(backendApiClient, 'get').mockResolvedValue({
      success: true,
      data: {
        summary: {
          totalCampaigns: 0,
          totalBudget: 0,
          totalSpent: 0,
          remainingBudget: 0,
          totalImpressions: 0,
          totalClicks: 0,
          ctrPercent: 0,
          totalLeads: 0,
          convertedLeads: 0,
          conversionRatePercent: 0,
          costPerLead: 0,
        },
        campaigns: [],
        trends: [],
        granularity: 'daily',
      },
      source: 'API',
    });

    await performanceService.getPerformanceReport(
      { campaignId: 'camp-1', granularity: 'daily' },
      false,
    );
    await performanceService.getPerformanceSummary({ startDate: '2027-01-01' }, false);
    await performanceService.getPerformanceTrends({ granularity: 'monthly' }, false);

    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/performance?campaignId=camp-1&granularity=daily',
      { bypassMockGuard: true },
    );
    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/performance/summary?startDate=2027-01-01',
      { bypassMockGuard: true },
    );
    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/performance/trends?granularity=monthly',
      { bypassMockGuard: true },
    );
  });
});
