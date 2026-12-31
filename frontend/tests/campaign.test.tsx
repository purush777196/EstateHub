import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignsPage } from '@/features/marketing/pages/MarketingDashboardPages';
import { campaignService } from '@/features/marketing/services/campaign.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';

describe('PR 091 – Marketing Campaign Creation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ campaigns: [] });
  });

  it('opens Create Campaign form, validates budget & dates, saves campaign as DRAFT, and shows status badges & toast', async () => {
    render(
      <>
        <MarketingCampaignsPage />
        <Toaster />
      </>,
    );

    expect(await screen.findByText('Campaign Management')).toBeInTheDocument();
    expect(screen.getByText('No marketing campaigns found.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Create Campaign/i }));

    // Trigger validation on invalid negative budget
    fireEvent.change(screen.getByLabelText(/Campaign Name/i), {
      target: { value: 'Hyderabad Luxury Villa Drive' },
    });
    fireEvent.change(screen.getByLabelText(/Campaign Description/i), {
      target: { value: 'Focused digital outreach for premium villas in Hyderabad.' },
    });
    fireEvent.change(screen.getByLabelText(/Campaign Budget \(INR\)/i), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /must be greater than zero/i,
    );

    // Reject endDate < startDate
    fireEvent.change(screen.getByLabelText(/Campaign Budget \(INR\)/i), {
      target: { value: '450000' },
    });
    fireEvent.change(screen.getByLabelText(/Campaign Start Date/i), {
      target: { value: '2027-04-10' },
    });
    fireEvent.change(screen.getByLabelText(/Campaign End Date/i), {
      target: { value: '2027-03-10' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /end date must be on or after the start date/i,
    );

    // Fix endDate and save as draft
    fireEvent.change(screen.getByLabelText(/Campaign End Date/i), {
      target: { value: '2027-05-10' },
    });
    fireEvent.change(screen.getByLabelText(/Campaign Objective/i), {
      target: { value: 'LUXURY_SHOWCASE' },
    });
    fireEvent.change(screen.getByLabelText(/Target Audience/i), {
      target: { value: 'NRI & Luxury Villa Buyers' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));

    await waitFor(() => {
      expect(screen.getByText('Showing 1 of 1 campaigns')).toBeInTheDocument();
    });
    expect(screen.getByText('Hyderabad Luxury Villa Drive')).toBeInTheDocument();
    expect(screen.getByText('Draft', { selector: 'span' })).toBeInTheDocument();
    expect(
      usePropertyStore.getState().campaigns[0],
    ).toMatchObject({
      name: 'Hyderabad Luxury Villa Drive',
      status: 'DRAFT',
      budget: 450000,
    });
  });

  it('enforces marketing manager authorization in mock mode and calls POST/GET /api/marketing/campaigns in API mode', async () => {
    useAuthStore.getState().loginAsRole('BUYER');
    const forbidden = await campaignService.createCampaign(
      {
        name: 'Unauthorized Campaign',
        description: 'Buyer trying to create a campaign.',
        objective: 'LEAD_GENERATION',
        targetAudience: 'NRI & Luxury Villa Buyers',
        targetCity: 'Hyderabad',
        channel: 'SEARCH',
        startDate: '2027-01-10',
        endDate: '2027-02-10',
        budget: 100000,
      },
      true,
    );
    expect(forbidden.success).toBe(false);
    expect(forbidden.statusCode).toBe(403);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: 'api-camp-1', status: 'DRAFT' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { items: [], count: 0 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await campaignService.createCampaign(
      {
        name: 'Spring Tower Campaign',
        description: 'Targeted awareness drive across coastal Andhra cities.',
        objective: 'PROJECT_LAUNCH',
        targetAudience: 'Capital Corridor Plot Investors',
        targetCity: 'Vijayawada',
        channel: 'FEATURED_BANNER',
        startDate: '2027-01-15',
        endDate: '2027-03-15',
        budget: 300000,
      },
      false,
    );
    await campaignService.listCampaigns({ status: 'DRAFT' }, false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/marketing/campaigns'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/marketing/campaigns?status=DRAFT'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
