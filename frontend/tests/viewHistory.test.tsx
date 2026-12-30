import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecentlyViewedProperties } from '@/features/buyer/components/RecentlyViewedProperties';
import { viewHistoryService } from '@/features/buyer/services/viewHistory.service';
import { PropertyDetailsPage } from '@/pages/public/PropertyDetailsPage';
import { usePreferenceStore } from '@/store/preferenceStore';

describe('PR 006 – Recently Viewed Property History', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    usePreferenceStore.setState({
      recentlyViewedIds: ['prop-001', 'prop-002'],
    });
  });

  it('automatically records viewed properties, prevents duplicates, and sorts newest first', async () => {
    await viewHistoryService.recordView('prop-001', true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await viewHistoryService.recordView('prop-003', true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    // Re-viewing prop-001 updates its timestamp and moves it to first without duplicating
    await viewHistoryService.recordView('prop-001', true);

    const ids = usePreferenceStore.getState().recentlyViewedIds;
    expect(ids.filter((id) => id === 'prop-001')).toHaveLength(1);
    expect(ids[0]).toBe('prop-001');
    expect(ids[1]).toBe('prop-003');

    // Automatically records on PropertyDetailsPage visit
    render(
      <MemoryRouter initialEntries={['/properties/prop-005']}>
        <Routes>
          <Route path="/properties/:id" element={<PropertyDetailsPage />} />
        </Routes>
        <Toaster />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(usePreferenceStore.getState().recentlyViewedIds[0]).toBe('prop-005');
    });
  });

  it('displays newest-first cards with timestamps, removes entries, clears history, and renders empty state', async () => {
    await viewHistoryService.recordView('prop-001', true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await viewHistoryService.recordView('prop-002', true);

    render(
      <MemoryRouter>
        <RecentlyViewedProperties />
        <Toaster />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('view-history-count')).toHaveTextContent('2 Viewed');
    expect(screen.getAllByText(/^Viewed /i).length).toBeGreaterThanOrEqual(2);

    const removeButtons = screen.getAllByRole('button', { name: /from viewing history/i });
    fireEvent.click(removeButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('view-history-count')).toHaveTextContent('1 Viewed');
    });

    fireEvent.click(screen.getByRole('button', { name: /Clear History/i }));

    await waitFor(() => {
      expect(screen.getByTestId('view-history-count')).toHaveTextContent('0 Viewed');
      expect(screen.getByText(/No recently viewed properties/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Discover Properties/i })).toBeInTheDocument();
    });
  });

  it('calls GET, POST, and DELETE /api/buyer/view-history endpoints when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              count: 1,
              items: [
                {
                  id: 'api-vh-1',
                  title: 'Emerald Sky Residence',
                  slug: 'emerald-sky-residence',
                  description: 'Luxury apartment',
                  listingType: 'SALE',
                  category: 'APARTMENT',
                  status: 'PUBLISHED',
                  price: 8500000,
                  builtUpArea: 1750,
                  bedrooms: 3,
                  bathrooms: 2,
                  addressLine: 'Benz Circle, Vijayawada',
                  location: { city: 'Vijayawada', locality: 'Benz Circle' },
                  images: [{ url: '/images/property-fallback.svg' }],
                  viewedAt: '2026-12-30T10:00:00.000Z',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { propertyId: 'api-vh-2', viewedAt: '2026-12-30T10:05:00.000Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, data: { propertyId: 'api-vh-2' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, data: { clearedCount: 1 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const listRes = await viewHistoryService.getViewHistory(false);
    expect(listRes.success).toBe(true);
    expect(listRes.data?.count).toBe(1);
    expect(listRes.data?.items[0].viewedAt).toBe('2026-12-30T10:00:00.000Z');

    const recordRes = await viewHistoryService.recordView('api-vh-2', false);
    expect(recordRes.success).toBe(true);

    const removeRes = await viewHistoryService.removeEntry('api-vh-2', false);
    expect(removeRes.success).toBe(true);

    const clearRes = await viewHistoryService.clearHistory(false);
    expect(clearRes.success).toBe(true);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/buyer/view-history'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/buyer/view-history/api-vh-2'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/buyer/view-history/api-vh-2'),
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('/buyer/view-history'),
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
