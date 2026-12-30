import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import PropertyPricing from '@/features/seller/pages/PropertyPricing';
import { demoPrices, formatPrice, priceDifference } from '@/features/seller/pages/pricingUtils';
import type { Listing } from '@/features/seller/pages/CreateProperty';
import { backendApiClient } from '@/services/apiClient';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function panel() {
  const item = { id: 'property', status: 'PUBLISHED', price: '20000', listingType: 'RENT', negotiable: true } as Listing;
  vi.spyOn(backendApiClient, 'get').mockResolvedValue({ success: true, source: 'API', data: [] });
  const patch = vi.spyOn(backendApiClient, 'patch').mockResolvedValue({ success: true, source: 'API', data: item });
  const replace = vi.fn();
  render(<PropertyPricing item={item} replace={replace} />);
  return { patch, replace, amount: screen.getByLabelText(/Monthly rent/), toggle: screen.getByLabelText('Negotiable price') };
}

it('formats sale and rental prices in INR and handles both directions', () => {
  expect(formatPrice(1234567.5, false)).toBe('₹12,34,567.5');
  expect(formatPrice(20000, true)).toBe('₹20,000 / month');
  expect(priceDifference(100, 110)).toBe('10.00% increase');
  expect(priceDifference(100, 75)).toBe('25.00% decrease');
  expect(priceDifference(0, 100)).toBe('');
});

it('shows newest prices first without counting identical amounts', () => {
  const history = [100, 200, 200, 150].map((price, i) => ({ price, date: String(i) }));
  expect(demoPrices(history).map(row => [row.oldPrice, row.newPrice])).toEqual([[200, 150], [100, 200]]);
});

it('previews discounts and cancels both inputs without saving', async () => {
  const { amount, toggle, patch } = panel();
  await screen.findByText('No price changes yet.');
  fireEvent.click(screen.getByText('Apply discount'));
  fireEvent.click(toggle);
  expect(amount).toHaveValue(19000);
  expect(screen.getByText(/5.00% decrease/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('Cancel'));
  expect(amount).toHaveValue(20000);
  expect(toggle).toBeChecked();
  expect(patch).not.toHaveBeenCalled();
});

it('rejects nonpositive amounts and saves valid edits together', async () => {
  const { amount, toggle, patch, replace } = panel();
  await screen.findByText('No price changes yet.');
  fireEvent.change(amount, { target: { value: '0' } });
  fireEvent.click(screen.getByText('Save pricing'));
  expect(patch).not.toHaveBeenCalled();
  fireEvent.change(amount, { target: { value: '25000.25' } });
  fireEvent.click(toggle);
  fireEvent.click(screen.getByText('Save pricing'));
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  expect(patch).toHaveBeenCalledWith('/seller/properties/property/price', { price: 25000.25, negotiable: false });
});
