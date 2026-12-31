import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RentalDiscovery } from '@/features/tenant/components/RentalDiscovery';
import { rentalSearchService } from '@/features/tenant/services/rentalSearch.service';

describe('PR 022 – Rental Property Discovery', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('filters rentals, validates rent range, opens details modal, and resets filters', async () => {
    render(
      <MemoryRouter>
        <RentalDiscovery pageSize={6} />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/available rental properties/i),
    ).toBeInTheDocument();

    // Only RENT badges should appear on discovered cards (no SALE/BUY badges)
    expect(screen.queryByText('BUY')).not.toBeInTheDocument();

    // Validate inverted monthly rent range
    const minRentInput = screen.getByLabelText(/Min Monthly Rent/i);
    const maxRentInput = screen.getByLabelText(/Max Monthly Rent/i);
    fireEvent.change(minRentInput, { target: { value: '60000' } });
    fireEvent.change(maxRentInput, { target: { value: '20000' } });
    fireEvent.click(screen.getByRole('button', { name: /Apply Filters/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Maximum monthly rent must be greater than or equal to minimum monthly rent/i,
    );

    // Apply impossible locality filter -> empty state
    fireEvent.change(minRentInput, { target: { value: '' } });
    fireEvent.change(maxRentInput, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Filter rentals by locality/i), {
      target: { value: 'NoSuchLocality999' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apply Filters/i }));

    expect(
      await screen.findByText(/No available rental properties match your filters/i),
    ).toBeInTheDocument();

    // Reset filters restores listings
    const resetButtons = screen.getAllByRole('button', { name: /Reset Filters/i });
    fireEvent.click(resetButtons[resetButtons.length - 1]);

    await waitFor(() => {
      expect(
        screen.queryByText(/No available rental properties match your filters/i),
      ).not.toBeInTheDocument();
    });

    // Open rental quick-view details modal
    const detailButtons = screen.getAllByRole('button', { name: /View Rental Details/i });
    fireEvent.click(detailButtons[0]);

    expect(
      await screen.findByRole('button', { name: /Open Full Property Page/i }),
    ).toBeInTheDocument();
  });

  it('calls GET /api/tenant/rentals and /api/tenant/rentals/:id when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                id: 'api-rent-1',
                title: '2 BHK Indiranagar Suite',
                slug: 'indiranagar-suite',
                description: 'Bright furnished apartment',
                listingType: 'RENT',
                category: 'APARTMENT',
                status: 'PUBLISHED',
                price: 34000,
                builtUpArea: 1200,
                bedrooms: 2,
                bathrooms: 2,
                furnishing: 'FURNISHED',
                addressLine: 'Indiranagar, Bengaluru',
                location: { city: 'Bengaluru', locality: 'Indiranagar' },
                images: [{ url: '/images/property-fallback.svg' }],
                amenities: [{ amenity: { name: 'Gym' } }],
              },
            ],
            pagination: { page: 1, limit: 9, total: 1, totalPages: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              id: 'api-rent-1',
              title: '2 BHK Indiranagar Suite',
              slug: 'indiranagar-suite',
              description: 'Bright furnished apartment',
              listingType: 'RENT',
              category: 'APARTMENT',
              status: 'PUBLISHED',
              price: 34000,
              builtUpArea: 1200,
              bedrooms: 2,
              bathrooms: 2,
              furnishing: 'FURNISHED',
              addressLine: 'Indiranagar, Bengaluru',
              location: { city: 'Bengaluru', locality: 'Indiranagar' },
              images: [{ url: '/images/property-fallback.svg' }],
              amenities: [{ amenity: { name: 'Gym' } }],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const listRes = await rentalSearchService.searchRentals(
      {
        city: 'Bengaluru',
        locality: 'Indiranagar',
        minRent: '20000',
        maxRent: '45000',
        propertyType: 'APARTMENT',
        bedrooms: '2',
        furnishing: 'FURNISHED',
        amenities: ['Gym'],
        sortBy: 'rent_asc',
        page: 1,
        limit: 9,
      },
      false,
    );

    expect(listRes.success).toBe(true);
    expect(listRes.data?.[0]).toMatchObject({
      id: 'api-rent-1',
      intent: 'RENT',
      price: 34000,
      amenities: ['Gym'],
    });

    const detailRes = await rentalSearchService.getRentalById('api-rent-1', false);
    expect(detailRes.success).toBe(true);
    expect(detailRes.data?.id).toBe('api-rent-1');

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/rentals?'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/rentals/api-rent-1'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
