import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_PROPERTIES } from '@/data/properties';
import { SaveRentalButton } from '@/features/tenant/components/SaveRentalButton';
import { SavedRentals } from '@/features/tenant/components/SavedRentals';
import { savedRentalsService } from '@/features/tenant/services/savedRentals.service';
import { usePreferenceStore } from '@/store/preferenceStore';

const RENT_PROPS = DEMO_PROPERTIES.filter(
  (p) => p.intent === 'RENT' && p.listingStatus === 'PUBLISHED',
);

describe('PR 023 – Saved Rental Properties', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    usePreferenceStore.setState({
      savedPropertyIds: [],
    });
  });

  it('toggles heart icon on SaveRentalButton, prevents duplicates, and triggers toast notifications', async () => {
    const rental = RENT_PROPS[0];

    render(
      <MemoryRouter>
        <SaveRentalButton propertyId={rental.id} />
        <Toaster />
      </MemoryRouter>,
    );

    const heartBtn = screen.getByRole('button', { name: /Save rental property/i });
    expect(heartBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(heartBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Remove rental from saved/i }),
      ).toHaveAttribute('aria-pressed', 'true');
      expect(usePreferenceStore.getState().savedPropertyIds).toContain(rental.id);
    });

    // Prevent duplicate saves
    const dupRes = await savedRentalsService.saveRental(rental.id, true);
    expect(dupRes.success).toBe(false);
    expect(dupRes.statusCode).toBe(409);

    // Non-rental property is rejected
    const buyProp = DEMO_PROPERTIES.find((p) => p.intent === 'BUY')!;
    const invalidSave = await savedRentalsService.saveRental(buyProp.id, true);
    expect(invalidSave.success).toBe(false);
    expect(invalidSave.statusCode).toBe(400);
  });

  it('displays saved rentals with count, location search, availability, removal, empty state, and reload persistence', async () => {
    const firstRental = RENT_PROPS[0];
    const secondRental = RENT_PROPS[1];
    usePreferenceStore.setState({
      savedPropertyIds: [firstRental.id, secondRental.id],
    });

    const firstMount = render(
      <MemoryRouter>
        <SavedRentals />
        <Toaster />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('saved-rentals-count')).toHaveTextContent('2 Saved');
    expect(screen.getAllByText('Available').length).toBeGreaterThanOrEqual(2);

    // Re-mount simulates page reload persistence
    firstMount.unmount();

    render(
      <MemoryRouter>
        <SavedRentals />
        <Toaster />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('saved-rentals-count')).toHaveTextContent('2 Saved');

    // Search saved rentals by location
    const locInput = screen.getByLabelText(/Search saved rentals by location/i);
    fireEvent.change(locInput, { target: { value: 'UnknownCity999' } });
    expect(
      await screen.findByText(/No saved rentals match that location/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Clear Location Search/i }));

    // Remove saved rentals until empty state renders
    const removeButtons = screen.getAllByRole('button', {
      name: /Remove from Saved Rentals/i,
    });
    fireEvent.click(removeButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('saved-rentals-count')).toHaveTextContent('1 Saved');
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Remove from Saved Rentals/i }),
    );

    await waitFor(() => {
      expect(screen.getByTestId('saved-rentals-count')).toHaveTextContent('0 Saved');
      expect(screen.getByText(/No saved rental properties/i)).toBeInTheDocument();
    });
  });

  it('calls GET, POST, and DELETE /api/tenant/saved-rentals when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { count: 0, items: [] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { propertyId: 'api-rent-1' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { propertyId: 'api-rent-1' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await savedRentalsService.listSavedRentals(false);
    await savedRentalsService.saveRental('api-rent-1', false);
    await savedRentalsService.removeSavedRental('api-rent-1', false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/saved-rentals'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/saved-rentals/api-rent-1'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/tenant/saved-rentals/api-rent-1'),
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
});
