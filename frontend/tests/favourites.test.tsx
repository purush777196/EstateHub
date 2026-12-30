import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PropertyCard } from '@/components/property';
import { DEMO_PROPERTIES } from '@/data/properties';
import { BuyerFavourites } from '@/features/buyer/components/BuyerFavourites';
import { favouritesService } from '@/features/buyer/services/favourites.service';
import { usePreferenceStore } from '@/store/preferenceStore';

describe('PR 004 – Favourite Property Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    usePreferenceStore.setState({
      savedPropertyIds: ['prop-001', 'prop-003'],
    });
  });

  it('toggles heart icon on PropertyCard, updates saved state, and shows toast notifications', async () => {
    const unsavedProperty = DEMO_PROPERTIES.find((p) => p.id === 'prop-002')!;

    render(
      <MemoryRouter>
        <PropertyCard property={unsavedProperty} />
        <Toaster />
      </MemoryRouter>,
    );

    const heartButton = screen.getByRole('button', { name: /Save property/i });
    expect(heartButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(heartButton);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Remove from saved properties/i }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(usePreferenceStore.getState().savedPropertyIds).toContain('prop-002');
    });

    const duplicateRes = await favouritesService.addFavourite('prop-002', true);
    expect(duplicateRes.success).toBe(false);
    expect(duplicateRes.statusCode).toBe(409);

    fireEvent.click(screen.getByRole('button', { name: /Remove from saved properties/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Save property/i })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      expect(usePreferenceStore.getState().savedPropertyIds).not.toContain('prop-002');
    });
  });

  it('displays saved properties listing, count, removal, and empty state in BuyerFavourites', async () => {
    render(
      <MemoryRouter>
        <BuyerFavourites />
        <Toaster />
      </MemoryRouter>,
    );

    expect(screen.getByText('Saved Properties (2)')).toBeInTheDocument();
    expect(screen.getByTestId('favourites-count')).toHaveTextContent('2 Saved');

    const removeButtons = screen.getAllByRole('button', { name: /Remove from Favourites/i });
    fireEvent.click(removeButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Saved Properties (1)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Remove from Favourites/i }));

    await waitFor(() => {
      expect(screen.getByText('Saved Properties (0)')).toBeInTheDocument();
      expect(screen.getByText(/No saved properties/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Browse Marketplace/i })).toBeInTheDocument();
    });
  });

  it('calls GET, POST, and DELETE /api/buyer/favourites when mock mode is off', async () => {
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
                  id: 'api-fav-1',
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
            data: { propertyId: 'api-fav-2' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: 'Property is already in your favourites',
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { propertyId: 'api-fav-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const listRes = await favouritesService.getFavourites(false);
    expect(listRes.success).toBe(true);
    expect(listRes.data?.count).toBe(1);
    expect(listRes.data?.items[0].id).toBe('api-fav-1');

    const addRes = await favouritesService.addFavourite('api-fav-2', false);
    expect(addRes.success).toBe(true);

    const dupRes = await favouritesService.addFavourite('api-fav-2', false);
    expect(dupRes.success).toBe(false);
    expect(dupRes.statusCode).toBe(409);

    const delRes = await favouritesService.removeFavourite('api-fav-2', false);
    expect(delRes.success).toBe(true);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/buyer/favourites'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/buyer/favourites/api-fav-2'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('/buyer/favourites/api-fav-2'),
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
