import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingAdsAudiencePage } from '@/features/marketing/pages/MarketingDashboardPages';
import {
  audienceSegmentFormSchema,
  audienceService,
  computeMatchingCohortCount,
} from '@/features/marketing/services/audience.service';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';

describe('PR 097 – Audience Segmentation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
  });

  it('computes aggregate cohort counts cleanly and rejects protected characteristics & inverted budgets', () => {
    const villaCount = computeMatchingCohortCount({
      interestCategory: 'BUYER',
      preferredLocations: ['Hyderabad', 'Bengaluru'],
      preferredPropertyTypes: ['VILLA'],
      budgetMin: 15000000,
      budgetMax: 60000000,
    });
    expect(villaCount).toBe(10000);

    const protectedResult = audienceSegmentFormSchema.safeParse({
      name: 'Blocked Segment',
      description: 'Should reject any protected attribute in schema.',
      preferredLocations: ['Hyderabad'],
      preferredPropertyTypes: ['VILLA'],
      interestCategory: 'BUYER',
      gender: 'FEMALE',
    });
    expect(protectedResult.success).toBe(false);

    const badBudgetResult = audienceSegmentFormSchema.safeParse({
      name: 'Bad Budget Range',
      description: 'Minimum budget exceeds maximum budget.',
      preferredLocations: ['Hyderabad'],
      preferredPropertyTypes: ['VILLA'],
      budgetMin: 30000000,
      budgetMax: 10000000,
      interestCategory: 'BUYER',
    });
    expect(badBudgetResult.success).toBe(false);
  });

  it('renders audience distribution chart, creates, searches/filters, edits, and deletes segments with confirmation', async () => {
    render(
      <MemoryRouter>
        <Toaster />
        <MarketingAdsAudiencePage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('NRI & Luxury Villa Buyers')).toBeInTheDocument();
    expect(screen.getByTestId('audience-distribution')).toBeInTheDocument();
    expect(screen.getByText('Audience Segment Distribution')).toBeInTheDocument();

    // Create new segment
    fireEvent.click(screen.getByRole('button', { name: /Create Segment/i }));
    const dialog = screen.getByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Segment Name'), {
      target: { value: 'Vizag Coastal Home Seekers' },
    });
    fireEvent.change(within(dialog).getByLabelText('Segment Description'), {
      target: { value: 'Consented buyer and tenant audience around Visakhapatnam.' },
    });
    fireEvent.change(within(dialog).getByLabelText('Interest Category'), {
      target: { value: 'TENANT' },
    });
    // Uncheck Hyderabad default and pick Visakhapatnam
    fireEvent.click(within(dialog).getByLabelText('Location Hyderabad'));
    fireEvent.click(within(dialog).getByLabelText('Location Visakhapatnam'));
    // Uncheck Apartment default and pick Independent House
    fireEvent.click(within(dialog).getByLabelText('Property type Apartment'));
    fireEvent.click(within(dialog).getByLabelText('Property type Independent House'));
    fireEvent.change(within(dialog).getByLabelText('Minimum Budget'), {
      target: { value: '15000' },
    });
    fireEvent.change(within(dialog).getByLabelText('Maximum Budget'), {
      target: { value: '50000' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /^Create Segment$/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(await screen.findByText('Vizag Coastal Home Seekers')).toBeInTheDocument();
    expect(screen.getByText(/Reach 3,100/i)).toBeInTheDocument();

    // Search & filter segments
    fireEvent.change(screen.getByLabelText('Filter interest category'), {
      target: { value: 'TENANT' },
    });
    fireEvent.change(screen.getByLabelText('Search audience segments'), {
      target: { value: 'Vizag' },
    });

    await waitFor(() => {
      expect(screen.queryByText('NRI & Luxury Villa Buyers')).not.toBeInTheDocument();
      expect(screen.getByText('Vizag Coastal Home Seekers')).toBeInTheDocument();
    });

    // Edit segment
    fireEvent.click(
      screen.getByRole('button', { name: /Edit segment Vizag Coastal Home Seekers/i }),
    );
    const editDialog = screen.getByRole('dialog');
    fireEvent.change(within(editDialog).getByLabelText('Segment Name'), {
      target: { value: 'Vizag Coastal & Rental Cohort' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: /Save Segment/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(await screen.findByText('Vizag Coastal & Rental Cohort')).toBeInTheDocument();

    // Delete with confirmation
    fireEvent.click(
      screen.getByRole('button', { name: /Delete segment Vizag Coastal & Rental Cohort/i }),
    );
    const deleteDialog = screen.getByRole('dialog');
    fireEvent.click(within(deleteDialog).getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(screen.queryByText('Vizag Coastal & Rental Cohort')).not.toBeInTheDocument();
    });
  });

  it('delegates to backend audience endpoints when useMock is false', async () => {
    const getSpy = vi.spyOn(backendApiClient, 'get').mockResolvedValue({
      success: true,
      data: {
        items: [],
        count: 0,
        totalMatchingAudience: 0,
        distribution: {
          byInterest: [
            { category: 'BUYER', audienceCount: 0 },
            { category: 'TENANT', audienceCount: 0 },
            { category: 'BOTH', audienceCount: 0 },
          ],
          bySegment: [],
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
    const deleteSpy = vi.spyOn(backendApiClient, 'delete').mockResolvedValue({
      success: true,
      data: { id: 'seg-1', removed: true },
      source: 'API',
    });

    await audienceService.listAudienceSegments(
      { interestCategory: 'BUYER', search: 'villa' },
      false,
    );
    await audienceService.createAudienceSegment(
      {
        name: 'API Buyer Cohort',
        description: 'Consented buyer audience submitted via API.',
        preferredLocations: ['Hyderabad'],
        preferredPropertyTypes: ['VILLA'],
        budgetMin: 10000000,
        budgetMax: 40000000,
        interestCategory: 'BUYER',
      },
      false,
    );
    await audienceService.updateAudienceSegment(
      'seg-1',
      {
        name: 'API Updated Cohort',
        description: 'Updated segment description via API.',
        preferredLocations: ['Hyderabad', 'Bengaluru'],
        preferredPropertyTypes: ['VILLA'],
        budgetMin: 12000000,
        budgetMax: 50000000,
        interestCategory: 'BOTH',
      },
      false,
    );
    await audienceService.deleteAudienceSegment('seg-1', false);

    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/audiences?interestCategory=BUYER&search=villa',
      { bypassMockGuard: true },
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/marketing/audiences',
      expect.objectContaining({ name: 'API Buyer Cohort', interestCategory: 'BUYER' }),
      { bypassMockGuard: true },
    );
    expect(patchSpy).toHaveBeenCalledWith(
      '/marketing/audiences/seg-1',
      expect.objectContaining({ name: 'API Updated Cohort', interestCategory: 'BOTH' }),
      { bypassMockGuard: true },
    );
    expect(deleteSpy).toHaveBeenCalledWith(
      '/marketing/audiences/seg-1',
      { bypassMockGuard: true },
    );
  });
});
