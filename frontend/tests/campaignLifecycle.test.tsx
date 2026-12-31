import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingCampaignsPage } from '@/features/marketing/pages/MarketingDashboardPages';
import { campaignLifecycleService } from '@/features/marketing/services/campaignLifecycle.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';

const INITIAL_CAMPAIGN: MarketingCampaign = {
  id: 'camp-9201',
  name: 'Hyderabad Festive Drive',
  description: 'Targeted showcase for luxury villas across West Hyderabad.',
  objective: 'LUXURY_SHOWCASE',
  channel: 'FEATURED_BANNER',
  targetAudience: 'NRI & Luxury Villa Buyers',
  targetCity: 'Hyderabad',
  budget: 350000,
  spent: 0,
  impressions: 1200,
  clicks: 48,
  leadsGenerated: 5,
  status: 'DRAFT',
  startDate: '2027-01-10',
  endDate: '2027-02-28',
  featuredPropertyIds: [],
};

describe('PR 092 – Campaign Editing and Lifecycle Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ campaigns: [INITIAL_CAMPAIGN] });
  });

  it('edits pre-filled campaign name, description and dates and transitions DRAFT -> ACTIVE -> PAUSED -> ACTIVE -> COMPLETED with confirmation dialogs', async () => {
    render(
      <>
        <MarketingCampaignsPage />
        <Toaster />
      </>,
    );

    expect(
      await screen.findByText('Hyderabad Festive Drive'),
    ).toBeInTheDocument();

    // Open pre-filled Edit Campaign modal
    fireEvent.click(screen.getByRole('button', { name: /Edit Campaign/i }));
    expect(screen.getByLabelText(/Edit Campaign Name/i)).toHaveValue(
      'Hyderabad Festive Drive',
    );

    // Reject endDate < startDate
    fireEvent.change(screen.getByLabelText(/Edit Campaign End Date/i), {
      target: { value: '2027-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /end date must be on or after the start date/i,
    );

    // Update name, description, and valid end date
    fireEvent.change(screen.getByLabelText(/Edit Campaign Name/i), {
      target: { value: 'Hyderabad Luxury Villa Drive v2' },
    });
    fireEvent.change(screen.getByLabelText(/Edit Campaign Description/i), {
      target: { value: 'Extended Q1 villa outreach across Jubilee Hills and Kokapet.' },
    });
    fireEvent.change(screen.getByLabelText(/Edit Campaign End Date/i), {
      target: { value: '2027-03-31' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Hyderabad Luxury Villa Drive v2'),
      ).toBeInTheDocument();
    });

    // DRAFT -> ACTIVE via confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /^Activate$/i }));
    expect(
      await screen.findByText(/Confirm Campaign Activation/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Activate/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Active', { selector: 'span' }),
      ).toBeInTheDocument();
    });

    // ACTIVE -> PAUSED via confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /^Pause$/i }));
    expect(
      await screen.findByText(/Confirm Pause Campaign/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Pause/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Paused', { selector: 'span' }),
      ).toBeInTheDocument();
    });

    // PAUSED -> ACTIVE (Resume)
    fireEvent.click(screen.getByRole('button', { name: /^Resume$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Resume/i }));
    await waitFor(() => {
      expect(
        screen.getByText('Active', { selector: 'span' }),
      ).toBeInTheDocument();
    });

    // ACTIVE -> COMPLETED
    fireEvent.click(screen.getByRole('button', { name: /^Complete$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Complete/i }));
    await waitFor(() => {
      expect(
        screen.getByText('Completed', { selector: 'span' }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: /Edit Campaign/i }),
    ).not.toBeInTheDocument();
  });

  it('prevents invalid status transitions (400) and calls PATCH endpoints when mock mode is off', async () => {
    usePropertyStore.setState({
      campaigns: [{ ...INITIAL_CAMPAIGN, status: 'COMPLETED' }],
    });

    const invalidRes = await campaignLifecycleService.transitionStatus(
      INITIAL_CAMPAIGN.id,
      'ACTIVE',
      true,
    );
    expect(invalidRes.success).toBe(false);
    expect(invalidRes.statusCode).toBe(400);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { ...INITIAL_CAMPAIGN, name: 'API Edited' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { ...INITIAL_CAMPAIGN, status: 'ACTIVE' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await campaignLifecycleService.updateCampaign(
      INITIAL_CAMPAIGN.id,
      {
        name: 'API Edited',
        description: INITIAL_CAMPAIGN.description,
        objective: INITIAL_CAMPAIGN.objective,
        targetAudience: INITIAL_CAMPAIGN.targetAudience!,
        targetCity: INITIAL_CAMPAIGN.targetCity,
        channel: INITIAL_CAMPAIGN.channel,
        startDate: INITIAL_CAMPAIGN.startDate,
        endDate: INITIAL_CAMPAIGN.endDate,
        budget: INITIAL_CAMPAIGN.budget,
      },
      false,
    );
    await campaignLifecycleService.transitionStatus(
      INITIAL_CAMPAIGN.id,
      'ACTIVE',
      false,
    );

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(`/marketing/campaigns/${INITIAL_CAMPAIGN.id}`),
      expect.objectContaining({ method: 'PATCH' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining(
        `/marketing/campaigns/${INITIAL_CAMPAIGN.id}/status`,
      ),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
