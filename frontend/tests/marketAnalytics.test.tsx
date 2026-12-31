import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalyticsOverviewPage } from '@/features/analytics/pages/AnalyticsDashboardPages';
import {
  marketAnalyticsService,
  safeAverage,
} from '@/features/analytics/services/marketAnalytics.service';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

function buildProperty(
  overrides: Partial<Property> &
    Pick<
      Property,
      'id' | 'title' | 'intent' | 'category' | 'price' | 'city' | 'listingStatus' | 'createdAt'
    >,
): Property {
  return {
    slug: overrides.id,
    description: 'Market analytics test property.',
    negotiable: true,
    priceHistory: [],
    locality: 'Central',
    address: 'Plot 1',
    lat: 17.4,
    lng: 78.4,
    builtUpArea: 2000,
    carpetArea: 1700,
    areaUnit: 'SQ_FT',
    bedrooms: 3,
    bathrooms: 3,
    balconies: 1,
    floorNumber: 1,
    totalFloors: 4,
    parkingSpaces: 1,
    furnishing: 'SEMI_FURNISHED',
    constructionStatus: 'READY_TO_MOVE',
    propertyAgeYears: 1,
    facing: 'East',
    amenities: ['Parking'],
    nearbyAmenities: [],
    images: ['https://example.com/p.jpg'],
    floorPlanUrl: 'https://example.com/plan.png',
    ownerId: 'seller-1',
    ownerName: 'Seller One',
    verificationStatus: 'VERIFIED',
    isFeatured: false,
    isTrending: false,
    isLuxury: false,
    viewsCount: 10,
    updatedAt: overrides.createdAt,
    ...overrides,
  };
}

const TEST_PROPERTIES: Property[] = [
  buildProperty({
    id: 'm-1',
    title: 'Hyderabad Sale Villa',
    intent: 'BUY',
    category: 'VILLA',
    price: 20000000,
    city: 'Hyderabad',
    listingStatus: 'PUBLISHED',
    createdAt: '2026-11-10',
  }),
  buildProperty({
    id: 'm-2',
    title: 'Hyderabad Sale Flat',
    intent: 'BUY',
    category: 'APARTMENT',
    price: 10000000,
    city: 'Hyderabad',
    listingStatus: 'PUBLISHED',
    createdAt: '2026-12-05',
  }),
  buildProperty({
    id: 'm-3',
    title: 'Bengaluru Rental Flat',
    intent: 'RENT',
    category: 'APARTMENT',
    price: 45000,
    city: 'Bengaluru',
    listingStatus: 'PUBLISHED',
    createdAt: '2026-12-18',
  }),
  buildProperty({
    id: 'm-hidden-draft',
    title: 'Excluded Draft Listing',
    intent: 'BUY',
    category: 'VILLA',
    price: 99000000,
    city: 'Mumbai',
    listingStatus: 'DRAFT',
    createdAt: '2026-12-20',
  }),
  buildProperty({
    id: 'm-hidden-archived',
    title: 'Excluded Archived Listing',
    intent: 'RENT',
    category: 'APARTMENT',
    price: 150000,
    city: 'Mumbai',
    listingStatus: 'ARCHIVED',
    createdAt: '2026-12-21',
  }),
];

describe('PR 101 – Property Market Analytics API & UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('ANALYTICS_MANAGER');
    usePropertyStore.setState({ properties: TEST_PROPERTIES });
  });

  it('safely computes zero averages on empty datasets without NaN', () => {
    expect(safeAverage(0, 0)).toBe(0);
    expect(safeAverage(30000000, 2)).toBe(15000000);
  });

  it('excludes draft/archived listings, computes separate sale/rent INR averages, renders Recharts, and filters by category & dates', async () => {
    render(
      <MemoryRouter>
        <Toaster />
        <AnalyticsOverviewPage />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('market-statistics-grid')).toBeInTheDocument();
    expect(screen.getByTestId('metric-published-total')).toHaveTextContent('3');
    expect(screen.getByTestId('metric-sale-total')).toHaveTextContent('2');
    expect(screen.getByTestId('metric-rent-total')).toHaveTextContent('1');
    expect(screen.getByTestId('metric-avg-sale')).toHaveTextContent('Rs. 1.5 Crore');
    expect(screen.getByTestId('metric-avg-rent')).toHaveTextContent('Rs. 45,000/month');

    // Excluded draft/archived Mumbai listings must not appear
    expect(screen.queryByTestId('location-row-Mumbai')).not.toBeInTheDocument();
    expect(await screen.findByTestId('location-row-Hyderabad')).toBeInTheDocument();
    expect(screen.getByTestId('location-row-Bengaluru')).toBeInTheDocument();

    expect(screen.getByTestId('property-distribution-charts')).toBeInTheDocument();
    expect(screen.getByText('Property Category Distribution')).toBeInTheDocument();
    expect(screen.getByText('Top Locations by Listing Count')).toBeInTheDocument();
    expect(screen.getByText('Monthly Listing Growth Trends')).toBeInTheDocument();

    // Filter to VILLA narrows published total to 1 (Hyderabad Sale Villa) and rental count to 0
    fireEvent.change(screen.getByLabelText('Market analytics category filter'), {
      target: { value: 'VILLA' },
    });

    expect(await screen.findByText('Reset Filters')).toBeInTheDocument();
    expect(screen.getByTestId('metric-published-total')).toHaveTextContent('1');
    expect(screen.getByTestId('metric-sale-total')).toHaveTextContent('1');
    expect(screen.getByTestId('metric-rent-total')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-avg-sale')).toHaveTextContent('Rs. 2 Crore');
    expect(screen.getByTestId('metric-avg-rent')).toHaveTextContent('Rs. 0/month');

    // Reset filters restores all 3 published listings
    fireEvent.click(screen.getByRole('button', { name: /Reset market filters/i }));
    expect(await screen.findByTestId('location-row-Bengaluru')).toBeInTheDocument();
    expect(screen.getByTestId('metric-published-total')).toHaveTextContent('3');
  });

  it('handles empty inventory cleanly and delegates to backend analytics endpoints when useMock is false', async () => {
    usePropertyStore.setState({ properties: [] });
    const emptyRes = await marketAnalyticsService.getMarketOverview({}, true);
    expect(emptyRes.success).toBe(true);
    expect(emptyRes.data?.overview).toEqual({
      totalPublishedProperties: 0,
      totalSaleProperties: 0,
      totalRentalProperties: 0,
      averageSellingPrice: 0,
      averageMonthlyRentalPrice: 0,
    });

    const getSpy = vi.spyOn(backendApiClient, 'get').mockResolvedValue({
      success: true,
      data: {
        overview: {
          totalPublishedProperties: 0,
          totalSaleProperties: 0,
          totalRentalProperties: 0,
          averageSellingPrice: 0,
          averageMonthlyRentalPrice: 0,
        },
        topLocations: [],
        filters: { category: null, startDate: null, endDate: null },
      },
      source: 'API',
    });

    await marketAnalyticsService.getMarketOverview({ category: 'VILLA' }, false);
    await marketAnalyticsService.getPropertyDistribution(
      { startDate: '2026-11-01', endDate: '2026-12-31' },
      false,
    );
    await marketAnalyticsService.getMarketTrends({}, false);

    expect(getSpy).toHaveBeenCalledWith(
      '/analytics/market-overview?category=VILLA',
      { bypassMockGuard: true },
    );
    expect(getSpy).toHaveBeenCalledWith(
      '/analytics/property-distribution?startDate=2026-11-01&endDate=2026-12-31',
      { bypassMockGuard: true },
    );
    expect(getSpy).toHaveBeenCalledWith('/analytics/market-trends', {
      bypassMockGuard: true,
    });
  });
});
