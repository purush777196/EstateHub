import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BuyerOffers } from '@/features/buyer/components/BuyerOffers';
import { offersService } from '@/features/buyer/services/offers.service';
import { PropertyDetailsPage } from '@/pages/public/PropertyDetailsPage';
import { usePropertyStore } from '@/store/propertyStore';

describe('PR 009 – Purchase Offers and Negotiation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates positive offer amount, submits offer from PropertyDetailsPage, and prevents duplicate active offers', async () => {
    usePropertyStore.setState({ offers: [] });

    render(
      <MemoryRouter initialEntries={['/properties/prop-001']}>
        <Routes>
          <Route path="/properties/:id" element={<PropertyDetailsPage />} />
        </Routes>
        <Toaster />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Make Offer/i }));

    const amountInput = screen.getByLabelText(/Offer Amount/i);
    fireEvent.change(amountInput, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Offer/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/greater than 0/i);

    fireEvent.change(amountInput, { target: { value: '8200000' } });
    fireEvent.change(screen.getByLabelText(/Offer Message/i), {
      target: { value: 'Pre-approved loan ready for 30-day closing' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit Offer/i }));

    expect(await screen.findByText(/Purchase offer submitted/i)).toBeInTheDocument();

    // Duplicate active offer on same property is blocked with 409
    const duplicate = await offersService.createOffer(
      { propertyId: 'prop-001', offerAmount: 8300000 },
      true,
    );
    expect(duplicate.success).toBe(false);
    expect(duplicate.statusCode).toBe(409);
  });

  it('lists offers, displays NegotiationTimeline, responds to counteroffers, and withdraws eligible offers', async () => {
    usePropertyStore.setState({
      offers: [
        {
          id: 'off-test-1',
          propertyId: 'prop-001',
          propertyTitle: '2 BHK Emerald Crest Sky Residences',
          askingPrice: 9000000,
          offerAmount: 8200000,
          counterAmount: 8600000,
          buyerId: 'buyer-001',
          buyerName: 'Aarav Reddy',
          sellerId: 'seller-001',
          sellerName: 'Kiran Seller',
          status: 'COUNTERED',
          financingType: 'HOME_LOAN',
          notes: 'Quick closing',
          timeline: [
            {
              date: '2026-12-28',
              actor: 'Aarav Reddy',
              action: 'Submitted offer of Rs. 82,00,000',
            },
            {
              date: '2026-12-29',
              actor: 'Kiran Seller',
              action: 'Countered with Rs. 86,00,000',
            },
          ],
          createdAt: '2026-12-28',
        },
        {
          id: 'off-test-2',
          propertyId: 'prop-003',
          propertyTitle: '4 BHK Skyline Signature Villa',
          askingPrice: 18000000,
          offerAmount: 17000000,
          buyerId: 'buyer-001',
          buyerName: 'Aarav Reddy',
          sellerId: 'seller-002',
          sellerName: 'Vikram Seller',
          status: 'SUBMITTED',
          financingType: 'HOME_LOAN',
          notes: 'Standard offer',
          timeline: [
            {
              date: '2026-12-30',
              actor: 'Aarav Reddy',
              action: 'Submitted offer of Rs. 1.70 Crore',
            },
          ],
          createdAt: '2026-12-30',
        },
      ],
    });

    render(
      <MemoryRouter>
        <BuyerOffers />
        <Toaster />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Offers & Negotiations \(2\)/i)).toBeInTheDocument();

    // View negotiation timeline
    const historyButtons = screen.getAllByRole('button', { name: /Negotiation History/i });
    fireEvent.click(historyButtons[0]);
    expect(
      await screen.findByRole('list', { name: /Negotiation history timeline/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Countered with Rs. 86,00,000/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    // Respond to COUNTERED offer -> Accept Counter
    fireEvent.click(screen.getByRole('button', { name: /Respond to Counter/i }));
    fireEvent.click(screen.getByRole('button', { name: /Accept Counter/i }));

    await waitFor(() => {
      expect(screen.getByText('ACCEPTED')).toBeInTheDocument();
    });

    // Withdraw remaining SUBMITTED offer (now only 1 withdraw button left)
    fireEvent.click(screen.getByRole('button', { name: /^Withdraw$/i }));

    await waitFor(() => {
      expect(screen.getByText('WITHDRAWN')).toBeInTheDocument();
    });
  });

  it('calls POST, GET, GET /:id, PATCH withdraw, and POST respond /api/buyer/offers endpoints when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { id: 'api-off-1', status: 'SUBMITTED' } }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { items: [], count: 0 } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { id: 'api-off-1' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { id: 'api-off-1', status: 'WITHDRAWN' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { id: 'api-off-2', status: 'ACCEPTED' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    await offersService.createOffer(
      { propertyId: '00000000-0000-0000-0000-000000000101', offerAmount: 8500000 },
      false,
    );
    await offersService.listOffers(false);
    await offersService.getOfferById('api-off-1', false);
    await offersService.withdrawOffer('api-off-1', 'Changed plan', false);
    await offersService.respondToCounteroffer('api-off-2', { action: 'ACCEPT' }, false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/buyer/offers'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/buyer/offers'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/buyer/offers/api-off-1'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('/buyer/offers/api-off-1/withdraw'),
      expect.objectContaining({ method: 'PATCH' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining('/buyer/offers/api-off-2/respond'),
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
