import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingAnalyticsPage } from '@/features/marketing/pages/MarketingDashboardPages';
import { marketingLeadService } from '@/features/marketing/services/marketingLead.service';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

const TEST_CAMPAIGNS: MarketingCampaign[] = [
  {
    id: 'camp-lead-1',
    name: 'Hyderabad Festive Villa Showcase',
    description: 'Luxury villas campaign.',
    objective: 'LEAD_GENERATION',
    channel: 'SEARCH',
    targetAudience: 'Villa Buyers',
    targetCity: 'Hyderabad',
    budget: 300000,
    spent: 120000,
    impressions: 18000,
    clicks: 640,
    leadsGenerated: 2,
    status: 'ACTIVE',
    startDate: '2026-12-20',
    endDate: '2027-02-28',
    featuredPropertyIds: [],
  },
  {
    id: 'camp-lead-2',
    name: 'Bengaluru Smart Flat Drive',
    description: 'Whitefield apartment launch.',
    objective: 'PROJECT_LAUNCH',
    channel: 'SOCIAL',
    targetAudience: 'IT Professionals',
    targetCity: 'Bengaluru',
    budget: 250000,
    spent: 80000,
    impressions: 14000,
    clicks: 500,
    leadsGenerated: 2,
    status: 'ACTIVE',
    startDate: '2026-12-22',
    endDate: '2027-03-15',
    featuredPropertyIds: [],
  },
];

describe('PR 098 – Campaign Lead Generation Tracking', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ campaigns: TEST_CAMPAIGNS });
  });

  it('displays lead summary, conversion percentage, Recharts source chart, filters, status updates, and records consented leads', async () => {
    render(
      <MemoryRouter>
        <Toaster />
        <MarketingAnalyticsPage />
      </MemoryRouter>,
    );

    // Seeded 4 leads: 1 CONVERTED => 25% conversion rate
    expect(await screen.findByText('Ananya Sharma')).toBeInTheDocument();
    expect(screen.getByTestId('lead-conversion-rate')).toHaveTextContent('25%');
    expect(screen.getByTestId('lead-source-chart')).toBeInTheDocument();
    expect(screen.getByText('Lead Source Distribution')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('campaign-lead-row-mlead-seed-3')).getByText('New'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('campaign-lead-row-mlead-seed-2')).getByText('Contacted'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('campaign-lead-row-mlead-seed-1')).getByText('Converted'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('campaign-lead-row-mlead-seed-4')).getByText('Closed'),
    ).toBeInTheDocument();

    // Filter by source SEARCH_ADS narrows list to Karthik Reddy
    fireEvent.change(screen.getByLabelText('Filter leads by source'), {
      target: { value: 'SEARCH_ADS' },
    });
    await waitFor(() => {
      expect(screen.queryByText('Ananya Sharma')).not.toBeInTheDocument();
      expect(screen.getByText('Karthik Reddy')).toBeInTheDocument();
    });

    // Reset filter and record a new consented lead
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(await screen.findByText('Ananya Sharma')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Record Consented Lead/i }));
    const dialog = screen.getByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Lead Customer Name'), {
      target: { value: 'Priya Verma' },
    });
    fireEvent.change(within(dialog).getByLabelText('Lead Customer Email'), {
      target: { value: 'priya.verma@consent.demo' },
    });
    fireEvent.change(within(dialog).getByLabelText('Lead Source'), {
      target: { value: 'REFERRAL' },
    });
    fireEvent.change(within(dialog).getByLabelText('Lead Property Interest'), {
      target: { value: 'Jubilee Courtyard Villa' },
    });
    fireEvent.click(within(dialog).getByLabelText('Customer consent confirmation'));
    fireEvent.click(within(dialog).getByRole('button', { name: /Save Lead/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(await screen.findByText('Priya Verma')).toBeInTheDocument();

    // Filter to Priya Verma by search and transition status NEW -> CONVERTED (5 total, 2 converted = 40%)
    fireEvent.change(screen.getByLabelText('Search campaign leads'), {
      target: { value: 'Priya' },
    });
    await waitFor(() => {
      expect(screen.queryByText('Ananya Sharma')).not.toBeInTheDocument();
      expect(screen.getByText('Priya Verma')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Mark Converted/i }));

    await waitFor(() => {
      expect(screen.getByTestId('lead-conversion-rate')).toHaveTextContent('40%');
    });
  });

  it('prevents duplicate customer leads under the same campaign and requires consent', async () => {
    const noConsentRes = await marketingLeadService.createLead(
      {
        campaignId: 'camp-lead-1',
        customerName: 'No Consent',
        customerEmail: 'noconsent@example.com',
        source: 'SEARCH_ADS',
        consentGranted: false as unknown as true,
      },
      true,
    );
    expect(noConsentRes.success).toBe(false);
    expect(noConsentRes.error).toMatch(/consent/i);

    await marketingLeadService.listLeads({}, true);
    const duplicateRes = await marketingLeadService.createLead(
      {
        campaignId: 'camp-lead-1',
        customerName: 'Ananya Duplicate',
        customerEmail: 'ANANYA.SHARMA@consent.demo',
        source: 'SEARCH_ADS',
        consentGranted: true,
      },
      true,
    );
    expect(duplicateRes.success).toBe(false);
    expect(duplicateRes.error).toMatch(/already recorded/i);
  });

  it('delegates to backend marketing lead endpoints when useMock is false', async () => {
    const getSpy = vi.spyOn(backendApiClient, 'get').mockResolvedValue({
      success: true,
      data: {
        items: [],
        count: 0,
        summary: {
          totalLeads: 0,
          byStatus: { NEW: 0, CONTACTED: 0, CONVERTED: 0, CLOSED: 0 },
          conversionRatePercent: 0,
          byCampaign: [],
          bySource: [],
        },
      },
      source: 'API',
    });
    const postSpy = vi.spyOn(backendApiClient, 'post').mockResolvedValue({
      success: true,
      source: 'API',
    });
    const patchSpy = vi.spyOn(backendApiClient, 'patch').mockResolvedValue({
      success: true,
      source: 'API',
    });

    await marketingLeadService.listLeads({ source: 'SEARCH_ADS', status: 'NEW' }, false);
    await marketingLeadService.getLeadSummary(false);
    await marketingLeadService.createLead(
      {
        campaignId: 'camp-lead-1',
        customerName: 'API Lead',
        customerEmail: 'api.lead@consent.demo',
        source: 'SEARCH_ADS',
        consentGranted: true,
      },
      false,
    );
    await marketingLeadService.updateLeadStatus('lead-1', 'CONTACTED', false);

    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/leads?source=SEARCH_ADS&status=NEW',
      { bypassMockGuard: true },
    );
    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/leads/summary',
      { bypassMockGuard: true },
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/marketing/leads',
      expect.objectContaining({ customerName: 'API Lead', consentGranted: true }),
      { bypassMockGuard: true },
    );
    expect(patchSpy).toHaveBeenCalledWith(
      '/marketing/leads/lead-1/status',
      { status: 'CONTACTED' },
      { bypassMockGuard: true },
    );
  });
});
