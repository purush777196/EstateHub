import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import SellerAnalytics from '@/features/seller/pages/SellerAnalytics';
import { chartMonths } from '@/features/seller/pages/SalesRevenueChart';
import { loadReport } from '@/features/seller/pages/sellerReports';
import { purchasesService, type BuyerPurchaseRecord } from '@/features/buyer/services/purchases.service';
import { useAuthStore } from '@/store/authStore';
import * as utils from '@/utils';

let sellerId: string;
beforeEach(() => {
  // jsdom does not perform layout. Give Recharts a measured dashboard card.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 520, 256));
  sellerId = useAuthStore.getState().loginAsRole('SELLER').id;
  const purchase = {
    id: 'sale1', sellerId, propertyId: 'p1', propertyTitle: '=Example', propertyCity: 'Pune',
    buyerName: 'Buyer', bookingStatus: 'CONFIRMED', purchaseStatus: 'COMPLETED',
    purchasedAt: '2026-01-15', agreedAmount: 1250000,
  } as BuyerPurchaseRecord;
  vi.spyOn(purchasesService, 'listPurchases').mockResolvedValue({
    success: true, source: 'MOCK', data: { count: 4, items: [
      purchase, { ...purchase, sellerId: 'someone-else' },
      { ...purchase, bookingStatus: 'CANCELLED' }, { ...purchase, purchaseStatus: 'REGISTRATION_PENDING' },
    ] },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.setState(useAuthStore.getInitialState());
});

it('fills months with no sales across years', () => {
  expect(chartMonths([{ month: '2025-12', sales: 1, revenue: 10 }, { month: '2026-02', sales: 1, revenue: 20 }])[1])
    .toEqual({ month: '2026-01', sales: 0, revenue: 0 });
  expect(chartMonths([])).toEqual([]);
});

it('keeps sales and analytics payloads separate and respects seller, booking, completion and date filters', async () => {
  const range = { from: '2026-01-15', to: '2026-01-15' };
  const sales = await loadReport('sales', sellerId, range);
  expect(sales.totalRevenue).toBe(1250000);
  expect(sales).not.toHaveProperty('performance');
  const analytics = await loadReport('analytics', sellerId, range);
  expect(analytics).not.toHaveProperty('items');
  expect(analytics).toMatchObject({ soldPropertyCount: 1, totalRevenue: 1250000, conversionRate: 0 });
});

it('displays INR, validates ranges and exports only the selected sales', async () => {
  const csv = vi.spyOn(utils, 'exportToCSV').mockImplementation(() => {});
  const { container } = render(<SellerAnalytics mode="sales" />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading');
  expect(await screen.findByText('Completed purchases')).toBeInTheDocument();
  await waitFor(() => {
    expect(container.querySelector('.recharts-bar-rectangle')).toBeInTheDocument();
    expect(container.querySelector('.recharts-line-dot')).toBeInTheDocument();
  });
  expect(screen.getAllByText('₹12,50,000').length).toBeGreaterThan(0);
  fireEvent.click(screen.getByText('Export CSV'));
  expect(csv).toHaveBeenCalledWith('seller-sales', [expect.objectContaining({ property: "'=Example", amount_INR: 1250000 })]);
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-02-01' } });
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-01-01' } });
  expect(screen.getByText('Apply dates')).toBeDisabled();
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-02-28' } });
  fireEvent.click(screen.getByText('Apply dates'));
  await waitFor(() => expect(screen.getByText('No completed sales')).toBeInTheDocument());
  expect(screen.getByText('Export CSV')).toBeDisabled();
});

it('renders performance instead of buyer details on the analytics page', async () => {
  render(<SellerAnalytics mode="analytics" />);
  expect(await screen.findByText('Best-performing properties')).toBeInTheDocument();
  expect(screen.queryByText('Completed purchases')).not.toBeInTheDocument();
  expect(screen.getByText('Enquiry-to-sale conversion')).toBeInTheDocument();
});
