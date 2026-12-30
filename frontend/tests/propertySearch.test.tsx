import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BuyerPropertySearch } from '@/features/buyer/components/BuyerPropertySearch';
import { propertyService } from '@/services';

function renderSearch() {
  return render(
    <MemoryRouter>
      <BuyerPropertySearch pageSize={6} />
    </MemoryRouter>,
  );
}

describe('PR 002 – Buyer Property Search UI & API Adapter', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('searches sale properties by keyword, shows no-results state, and clears search', async () => {
    renderSearch();

    expect(await screen.findByText(/published sale properties/i)).toBeInTheDocument();

    const input = screen.getByLabelText(/Search sale properties by title, city, or locality/i);
    fireEvent.change(input, { target: { value: 'vijayawada' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));

    await waitFor(() => {
      expect(screen.getByText(/matching "vijayawada"/i)).toBeInTheDocument();
    });

    fireEvent.change(input, { target: { value: 'NoSuchCity999' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));

    expect(await screen.findByText(/No matching sale properties found/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Clear Search/i }));
    await waitFor(() => {
      expect(screen.queryByText(/No matching sale properties found/i)).not.toBeInTheDocument();
    });
  });

  it('calls GET /api/properties/search with pagination and maps backend DTOs when mock mode is off', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: [
            {
              id: 'api-prop-1',
              title: 'Skyline Villa Jubilee Hills',
              slug: 'skyline-villa',
              description: 'Spacious luxury villa',
              listingType: 'SALE',
              category: 'VILLA',
              status: 'PUBLISHED',
              price: 25000000,
              builtUpArea: 3200,
              bedrooms: 4,
              bathrooms: 4,
              addressLine: 'Jubilee Hills, Hyderabad',
              location: { city: 'Hyderabad', locality: 'Jubilee Hills' },
              images: [{ url: '/images/property-fallback.svg' }],
            },
          ],
          pagination: { page: 2, limit: 5, total: 12, totalPages: 3 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await propertyService.searchSaleProperties(
      { q: 'Hyderabad', page: 2, limit: 5 },
      false,
    );

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/properties/search?q=Hyderabad&page=2&limit=5'),
      expect.any(Object),
    );
    expect(res.success).toBe(true);
    expect(res.source).toBe('API');
    expect(res.data?.[0]).toMatchObject({
      id: 'api-prop-1',
      title: 'Skyline Villa Jubilee Hills',
      city: 'Hyderabad',
      locality: 'Jubilee Hills',
      intent: 'BUY',
      price: 25000000,
    });
    expect(res.pagination).toEqual({ page: 2, limit: 5, total: 12, totalPages: 3 });
  });
});
