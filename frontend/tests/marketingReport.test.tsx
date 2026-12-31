import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingAnalyticsPage } from '@/features/marketing/pages/MarketingDashboardPages';
import {
  buildSanitizedReportCsv,
  marketingReportService,
  sanitizeCsvCell,
} from '@/features/marketing/services/marketingReport.service';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

const TEST_CAMPAIGNS: MarketingCampaign[] = [
  {
    id: 'camp-rep-1',
    name: '=CMD("calc") Festive Villa Campaign',
    description: 'Search campaign for report & CSV sanitization tests.',
    objective: 'LEAD_GENERATION',
    channel: 'SEARCH',
    targetAudience: 'Luxury Villa Buyers',
    targetCity: 'Hyderabad',
    budget: 400000,
    spent: 160000,
    impressions: 12000,
    clicks: 600,
    leadsGenerated: 3,
    status: 'ACTIVE',
    startDate: '2026-12-21',
    endDate: '2027-02-28',
    featuredPropertyIds: [],
  },
  {
    id: 'camp-rep-2',
    name: 'Bengaluru Rental Awareness',
    description: 'Social campaign for rental corridor.',
    objective: 'BRAND_AWARENESS',
    channel: 'SOCIAL',
    targetAudience: 'IT Professionals',
    targetCity: 'Bengaluru',
    budget: 200000,
    spent: 40000,
    impressions: 8000,
    clicks: 240,
    leadsGenerated: 1,
    status: 'ACTIVE',
    startDate: '2027-01-10',
    endDate: '2027-03-31',
    featuredPropertyIds: [],
  },
];

describe('PR 100 – Marketing Reports and CSV Export', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ campaigns: TEST_CAMPAIGNS });

    Object.defineProperty(URL, 'createObjectURL', {
      writable: true,
      configurable: true,
      value: vi.fn(() => 'blob:mock-csv-url'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      writable: true,
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  it('sanitizes formula injection characters and excludes personal customer data in CSV output', () => {
    expect(sanitizeCsvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(sanitizeCsvCell('+100')).toBe('"\'+100"');
    expect(sanitizeCsvCell('-200')).toBe('"\'-200"');
    expect(sanitizeCsvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(sanitizeCsvCell('\tcmd')).toBe('"\'\tcmd"');

    const csv = buildSanitizedReportCsv([
      {
        campaignId: 'camp-rep-1',
        campaignName: '=CMD("calc") Festive Villa Campaign',
        channel: 'SEARCH',
        status: 'ACTIVE',
        startDate: '2026-12-21',
        endDate: '2027-02-28',
        impressions: 12000,
        clicks: 600,
        ctrPercent: 5,
        leadsCount: 3,
        newLeads: 1,
        contactedLeads: 1,
        convertedLeads: 1,
        closedLeads: 0,
        conversionRatePercent: 33.33,
        allocatedBudgetInr: 400000,
        spentInr: 160000,
        remainingBudgetInr: 240000,
        utilizationPercent: 40,
        costPerLeadInr: 53333.33,
      },
    ]);

    expect(csv).toContain('"\'=CMD(""calc"") Festive Villa Campaign"');
    expect(csv).not.toContain('customerEmail');
    expect(csv).not.toContain('customerPhone');
    expect(csv).not.toContain('@consent.demo');
  });

  it('renders marketing reports preview, switches daily/weekly/monthly intervals, filters, and downloads CSV', async () => {
    render(
      <MemoryRouter>
        <Toaster />
        <MarketingAnalyticsPage />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('marketing-reports-section')).toBeInTheDocument();
    expect(
      await screen.findByTestId('report-preview-row-camp-rep-1'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('report-preview-row-camp-rep-2'),
    ).toBeInTheDocument();

    // Switch interval daily -> weekly -> monthly
    fireEvent.change(screen.getByLabelText('Report interval filter'), {
      target: { value: 'weekly' },
    });
    expect(await screen.findByTestId('report-period-2026-W52')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Report interval filter'), {
      target: { value: 'monthly' },
    });
    expect(await screen.findByTestId('report-period-2026-12')).toBeInTheDocument();

    // Change report type and filter by specific campaign
    fireEvent.change(screen.getByLabelText('Report type filter'), {
      target: { value: 'EXPENDITURE' },
    });
    fireEvent.change(screen.getByLabelText('Report campaign filter'), {
      target: { value: 'camp-rep-2' },
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId('report-preview-row-camp-rep-1'),
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId('report-preview-row-camp-rep-2'),
      ).toBeInTheDocument();
    });

    // Download CSV shows success notification & calls URL.createObjectURL
    fireEvent.click(screen.getByRole('button', { name: /Download CSV report/i }));
    expect(await screen.findByText(/Downloaded estatehub-expenditure-monthly-report\.csv/i)).toBeInTheDocument();
    expect(URL.createObjectURL).toHaveBeenCalled();

    // Reset report filters restores both campaigns
    fireEvent.click(screen.getByRole('button', { name: /Reset report filters/i }));
    expect(
      await screen.findByTestId('report-preview-row-camp-rep-1'),
    ).toBeInTheDocument();
  });

  it('rejects inverted custom dates and delegates to backend endpoints when useMock is false', async () => {
    const badRange = await marketingReportService.generateReport(
      { startDate: '2027-02-20', endDate: '2027-01-01' },
      true,
    );
    expect(badRange.success).toBe(false);
    expect(badRange.error).toMatch(/End date/i);

    const badExport = await marketingReportService.exportReportCsv(
      { startDate: '2027-02-20', endDate: '2027-01-01' },
      true,
    );
    expect(badExport.success).toBe(false);

    const getSpy = vi.spyOn(backendApiClient, 'get').mockResolvedValue({
      success: true,
      data: {
        reportType: 'LEAD_GENERATION',
        interval: 'weekly',
        filters: { campaignId: null, startDate: null, endDate: null },
        summary: {
          totalCampaigns: 0,
          totalBudget: 0,
          totalSpent: 0,
          remainingBudget: 0,
          utilizationPercent: 0,
          totalImpressions: 0,
          totalClicks: 0,
          ctrPercent: 0,
          totalLeads: 0,
          convertedLeads: 0,
          conversionRatePercent: 0,
          costPerLead: 0,
        },
        rows: [],
        periodBreakdown: [],
        generatedAt: new Date().toISOString(),
      },
      source: 'API',
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response('"Campaign ID","Campaign Name"\n"1","Safe"', { status: 200 }),
      );

    await marketingReportService.generateReport(
      { reportType: 'LEAD_GENERATION', interval: 'weekly' },
      false,
    );
    await marketingReportService.exportReportCsv(
      { reportType: 'LEAD_GENERATION', interval: 'weekly' },
      false,
    );

    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/reports?reportType=LEAD_GENERATION&interval=weekly',
      { bypassMockGuard: true },
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/marketing/reports/export?reportType=LEAD_GENERATION&interval=weekly'),
      expect.any(Object),
    );
  });
});
