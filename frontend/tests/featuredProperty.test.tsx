import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingFeaturedPromosPage } from '@/features/marketing/pages/MarketingDashboardPages';
import {
  computeFeaturedStatus,
  featuredPropertyService,
} from '@/features/marketing/services/featuredProperty.service';
import { HomePage } from '@/pages/public/HomePage';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

const STORAGE_KEY = 'estatehub_featured_property_slots_v1';

function isoOffsetDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function buildTestProperty(overrides: Partial<Property> & Pick<Property, 'id' | 'title' | 'slug' | 'city' | 'locality' | 'price' | 'isFeatured'>): Property {
  return {
    description: 'Verified showcase residence.',
    intent: 'BUY',
    category: 'VILLA',
    negotiable: true,
    priceHistory: [],
    address: 'Road No 45',
    lat: 17.43,
    lng: 78.41,
    builtUpArea: 3200,
    carpetArea: 2800,
    areaUnit: 'SQ_FT',
    bedrooms: 4,
    bathrooms: 4,
    balconies: 2,
    floorNumber: 1,
    totalFloors: 2,
    parkingSpaces: 2,
    furnishing: 'SEMI_FURNISHED',
    constructionStatus: 'READY_TO_MOVE',
    propertyAgeYears: 1,
    facing: 'East',
    amenities: ['Clubhouse'],
    nearbyAmenities: [],
    images: ['https://example.com/villa.jpg'],
    floorPlanUrl: 'https://example.com/floorplan.png',
    ownerId: 'seller-1',
    ownerName: 'Rajesh Owner',
    verificationStatus: 'VERIFIED',
    listingStatus: 'PUBLISHED',
    isTrending: false,
    isLuxury: true,
    viewsCount: 120,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-20',
    ...overrides,
  };
}

const TEST_PROPERTIES: Property[] = [
  buildTestProperty({
    id: 'prop-pub-1',
    title: 'Jubilee Emerald Villa',
    slug: 'jubilee-emerald-villa',
    city: 'Hyderabad',
    locality: 'Jubilee Hills',
    price: 28500000,
    isFeatured: true,
  }),
  buildTestProperty({
    id: 'prop-pub-2',
    title: 'Whitefield Horizon Flat',
    slug: 'whitefield-horizon-flat',
    category: 'APARTMENT',
    city: 'Bengaluru',
    locality: 'Whitefield',
    price: 11500000,
    isFeatured: false,
  }),
  buildTestProperty({
    id: 'prop-pub-3',
    title: 'Expired Promo Residence',
    slug: 'expired-promo-residence',
    category: 'INDEPENDENT_HOUSE',
    city: 'Pune',
    locality: 'Baner',
    price: 9200000,
    isFeatured: true,
  }),
];

describe('PR 094 – Featured Property Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)')) {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      });
    }
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ properties: TEST_PROPERTIES });
  });

  it('computes Active, Scheduled, and Expired status badges and excludes expired entries from homepage showcase', () => {
    expect(computeFeaturedStatus(isoOffsetDays(-1), isoOffsetDays(10))).toBe('ACTIVE');
    expect(computeFeaturedStatus(isoOffsetDays(2), isoOffsetDays(10))).toBe('SCHEDULED');
    expect(computeFeaturedStatus(isoOffsetDays(-15), isoOffsetDays(-1))).toBe('EXPIRED');

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'slot-1',
          propertyId: 'prop-pub-1',
          startDate: isoOffsetDays(-1),
          endDate: isoOffsetDays(15),
          priority: 2,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'slot-2',
          propertyId: 'prop-pub-2',
          startDate: isoOffsetDays(-1),
          endDate: isoOffsetDays(15),
          priority: 1,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'slot-3',
          propertyId: 'prop-pub-3',
          startDate: isoOffsetDays(-20),
          endDate: isoOffsetDays(-5),
          priority: 1,
          createdAt: new Date().toISOString(),
        },
      ]),
    );

    const homepageFeatured = featuredPropertyService.getHomepageFeaturedProperties(TEST_PROPERTIES, 6);
    expect(homepageFeatured.map((p) => p.id)).toEqual(['prop-pub-2', 'prop-pub-1']);
  });

  it('lists featured listings, supports search & status filter, adds, edits priority, and removes featured properties', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'slot-active',
          propertyId: 'prop-pub-1',
          startDate: isoOffsetDays(-1),
          endDate: isoOffsetDays(10),
          priority: 1,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'slot-expired',
          propertyId: 'prop-pub-3',
          startDate: isoOffsetDays(-20),
          endDate: isoOffsetDays(-5),
          priority: 3,
          createdAt: new Date().toISOString(),
        },
      ]),
    );

    render(
      <MemoryRouter>
        <Toaster />
        <MarketingFeaturedPromosPage />
      </MemoryRouter>,
    );

    // Default excludes expired entries
    expect(await screen.findByText('Jubilee Emerald Villa')).toBeInTheDocument();
    expect(screen.queryByText('Expired Promo Residence')).not.toBeInTheDocument();
    const activeCard = screen.getByTestId('featured-property-card-prop-pub-1');
    expect(within(activeCard).getByText('Active')).toBeInTheDocument();

    // Switching filter to Expired Only reveals the expired listing with Expired badge
    fireEvent.change(screen.getByLabelText('Filter featured status'), {
      target: { value: 'EXPIRED' },
    });
    expect(await screen.findByText('Expired Promo Residence')).toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();

    // Switch back to Active & Scheduled and add Whitefield Horizon Flat as Scheduled
    fireEvent.change(screen.getByLabelText('Filter featured status'), {
      target: { value: 'NON_EXPIRED' },
    });
    expect(await screen.findByText('Jubilee Emerald Villa')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add Featured Property/i }));
    fireEvent.change(screen.getByLabelText('Eligible Property'), {
      target: { value: 'prop-pub-2' },
    });
    fireEvent.change(screen.getByLabelText('Featured Start Date'), {
      target: { value: isoOffsetDays(2) },
    });
    fireEvent.change(screen.getByLabelText('Featured Expiry Date'), {
      target: { value: isoOffsetDays(12) },
    });
    fireEvent.change(screen.getByLabelText('Display Priority'), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add to Featured/i }));

    expect(await screen.findByText('Whitefield Horizon Flat')).toBeInTheDocument();
    expect(screen.getByText('Scheduled')).toBeInTheDocument();

    // Search filter narrows results
    fireEvent.change(screen.getByLabelText('Search featured properties'), {
      target: { value: 'Whitefield' },
    });
    await waitFor(() => {
      expect(screen.queryByText('Jubilee Emerald Villa')).not.toBeInTheDocument();
      expect(screen.getByText('Whitefield Horizon Flat')).toBeInTheDocument();
    });

    // Edit schedule & priority
    fireEvent.click(
      screen.getByRole('button', { name: /Edit featured schedule for Whitefield Horizon Flat/i }),
    );
    fireEvent.change(screen.getByLabelText('Display Priority'), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Schedule/i }));

    expect(await screen.findByText(/Priority #5/i)).toBeInTheDocument();

    // Remove featured listing
    fireEvent.click(
      screen.getByRole('button', { name: /Remove featured listing Whitefield Horizon Flat/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Confirm Remove/i }));

    await waitFor(() => {
      expect(screen.queryByText('Whitefield Horizon Flat')).not.toBeInTheDocument();
    });
  });

  it('prevents overlapping featured periods for the same property', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'slot-1',
          propertyId: 'prop-pub-1',
          startDate: isoOffsetDays(0),
          endDate: isoOffsetDays(10),
          priority: 1,
          createdAt: new Date().toISOString(),
        },
      ]),
    );

    const overlapRes = await featuredPropertyService.addFeaturedProperty(
      {
        propertyId: 'prop-pub-1',
        startDate: isoOffsetDays(5),
        endDate: isoOffsetDays(15),
        priority: 2,
      },
      true,
    );

    expect(overlapRes.success).toBe(false);
    expect(overlapRes.error).toMatch(/overlapping/i);
  });

  it('displays only active featured properties on HomePage and excludes expired ones', () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'slot-active',
          propertyId: 'prop-pub-1',
          startDate: isoOffsetDays(-1),
          endDate: isoOffsetDays(15),
          priority: 1,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'slot-expired',
          propertyId: 'prop-pub-3',
          startDate: isoOffsetDays(-20),
          endDate: isoOffsetDays(-2),
          priority: 1,
          createdAt: new Date().toISOString(),
        },
      ]),
    );

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    const featuredSection = screen.getByRole('heading', { name: 'Featured Properties' }).closest('section');
    expect(featuredSection).not.toBeNull();
    expect(within(featuredSection!).getByText('Jubilee Emerald Villa')).toBeInTheDocument();
    expect(within(featuredSection!).queryByText('Expired Promo Residence')).not.toBeInTheDocument();
  });

  it('delegates to backend featured property endpoints when useMock is false', async () => {
    const getSpy = vi.spyOn(backendApiClient, 'get').mockResolvedValue({
      success: true,
      data: {
        items: [],
        count: 0,
        summary: { activeCount: 0, scheduledCount: 0, expiredCount: 0, totalNonExpired: 0 },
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
      data: { id: 'slot-1', propertyId: 'prop-pub-1', removed: true },
      source: 'API',
    });

    await featuredPropertyService.listFeaturedProperties({ search: 'villa' }, false);
    await featuredPropertyService.addFeaturedProperty(
      {
        propertyId: 'prop-pub-1',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(10),
        priority: 1,
      },
      false,
    );
    await featuredPropertyService.updateFeaturedProperty('slot-1', { priority: 2 }, false);
    await featuredPropertyService.removeFeaturedProperty('slot-1', false);

    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/featured-properties?search=villa',
      { bypassMockGuard: true },
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/marketing/featured-properties',
      expect.objectContaining({ propertyId: 'prop-pub-1', priority: 1 }),
      { bypassMockGuard: true },
    );
    expect(patchSpy).toHaveBeenCalledWith(
      '/marketing/featured-properties/slot-1',
      { priority: 2 },
      { bypassMockGuard: true },
    );
    expect(deleteSpy).toHaveBeenCalledWith(
      '/marketing/featured-properties/slot-1',
      { bypassMockGuard: true },
    );
  });
});
