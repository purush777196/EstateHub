import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BuyerPropertySearch } from '@/features/buyer/components/BuyerPropertySearch';
import {
  buildPropertySearchQueryParams,
  DEFAULT_BUYER_PROPERTY_FILTERS,
  matchesBuyerPropertyFilters,
  validateBuyerPropertyFilters,
} from '@/features/buyer/utils/propertyFilterUtils';
import { propertyService } from '@/services';
import type { Property } from '@/types';

const SAMPLE_PROPERTY: Property = {
  id: 'sample-1',
  title: 'Emerald Sky Residence',
  slug: 'emerald-sky-residence',
  description: 'Modern apartment',
  intent: 'BUY',
  category: 'APARTMENT',
  price: 8500000,
  negotiable: true,
  priceHistory: [],
  city: 'Hyderabad',
  locality: 'Jubilee Hills',
  address: 'Road 12, Jubilee Hills, Hyderabad',
  lat: 17.385,
  lng: 78.4867,
  builtUpArea: 1800,
  carpetArea: 1450,
  areaUnit: 'SQ_FT',
  bedrooms: 3,
  bathrooms: 2,
  balconies: 1,
  floorNumber: 4,
  totalFloors: 12,
  parkingSpaces: 1,
  furnishing: 'SEMI_FURNISHED',
  constructionStatus: 'READY_TO_MOVE',
  propertyAgeYears: 1,
  facing: 'East',
  amenities: ['Swimming Pool', 'Clubhouse', '24x7 Security'],
  nearbyAmenities: [],
  images: ['/images/property-fallback.svg'],
  floorPlanUrl: '/images/floorplan-fallback.svg',
  ownerId: 'seller-1',
  ownerName: 'Seller One',
  verificationStatus: 'VERIFIED',
  listingStatus: 'PUBLISHED',
  isFeatured: true,
  isLuxury: false,
  isTrending: false,
  viewsCount: 10,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-02',
};

describe('PR 003 – Advanced Property Filtering Utilities & Buyer UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates ranges, builds query params, and filters properties accurately', () => {
    expect(
      validateBuyerPropertyFilters({
        ...DEFAULT_BUYER_PROPERTY_FILTERS,
        minPrice: '9000000',
        maxPrice: '5000000',
      }),
    ).toMatch(/Maximum price/i);

    expect(
      validateBuyerPropertyFilters({
        ...DEFAULT_BUYER_PROPERTY_FILTERS,
        minArea: '3000',
        maxArea: '1500',
      }),
    ).toMatch(/Maximum area/i);

    const qs = buildPropertySearchQueryParams({
      q: 'Emerald',
      page: 1,
      limit: 9,
      location: 'Hyderabad',
      propertyType: 'APARTMENT',
      minPrice: '5000000',
      maxPrice: '10000000',
      minArea: '1200',
      maxArea: '2200',
      amenities: ['Swimming Pool', 'Clubhouse'],
    });
    expect(qs.get('location')).toBe('Hyderabad');
    expect(qs.get('propertyType')).toBe('APARTMENT');
    expect(qs.get('amenities')).toBe('Swimming Pool,Clubhouse');

    expect(
      matchesBuyerPropertyFilters(SAMPLE_PROPERTY, {
        location: 'Jubilee Hills',
        propertyType: 'APARTMENT',
        minPrice: '7000000',
        maxPrice: '9000000',
        minArea: '1500',
        maxArea: '2000',
        amenities: ['Swimming Pool', 'Clubhouse'],
      }),
    ).toBe(true);

    expect(
      matchesBuyerPropertyFilters(SAMPLE_PROPERTY, {
        amenities: ['Swimming Pool', 'EV Charging'],
      }),
    ).toBe(false);
  });

  it('validates filter ranges in the UI, applies filters, and resets filters', async () => {
    render(
      <MemoryRouter>
        <BuyerPropertySearch pageSize={6} />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/published sale properties/i)).toBeInTheDocument();

    const minPriceInput = screen.getByLabelText(/Min Price/i);
    const maxPriceInput = screen.getByLabelText(/Max Price/i);
    fireEvent.change(minPriceInput, { target: { value: '20000000' } });
    fireEvent.change(maxPriceInput, { target: { value: '5000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Apply Filters/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Maximum price must be greater than or equal to minimum price/i,
    );

    fireEvent.change(minPriceInput, { target: { value: '2000000' } });
    fireEvent.change(maxPriceInput, { target: { value: '30000000' } });
    fireEvent.change(screen.getByLabelText(/Location/i), { target: { value: 'Hyderabad' } });
    fireEvent.change(screen.getByLabelText(/Property Type/i), { target: { value: 'VILLA' } });
    fireEvent.change(screen.getByLabelText(/Min Area/i), { target: { value: '1000' } });
    fireEvent.change(screen.getByLabelText(/Max Area/i), { target: { value: '5000' } });
    fireEvent.click(screen.getByLabelText('Clubhouse'));
    fireEvent.click(screen.getByRole('button', { name: /Apply Filters/i }));

    await waitFor(() => {
      expect(screen.getByText(/5 filters applied/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Reset Filters/i }));

    await waitFor(() => {
      expect(screen.queryByText(/filters? applied/i)).not.toBeInTheDocument();
    });
  });

  it('forwards advanced filter params to GET /api/properties/search when mock mode is off', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: [
            {
              id: 'api-prop-2',
              title: 'Crown Villa',
              slug: 'crown-villa',
              description: 'Luxury gated villa',
              listingType: 'SALE',
              category: 'VILLA',
              status: 'PUBLISHED',
              price: 22000000,
              builtUpArea: 3000,
              bedrooms: 4,
              bathrooms: 4,
              addressLine: 'Gachibowli, Hyderabad',
              location: { city: 'Hyderabad', locality: 'Gachibowli' },
              images: [{ url: '/images/property-fallback.svg' }],
              amenities: [{ amenity: { name: 'Swimming Pool' } }],
            },
          ],
          pagination: { page: 1, limit: 9, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await propertyService.searchSaleProperties(
      {
        q: 'Crown',
        location: 'Hyderabad',
        propertyType: 'VILLA',
        minPrice: '15000000',
        maxPrice: '30000000',
        minArea: '2500',
        maxArea: '4000',
        amenities: ['Swimming Pool'],
        page: 1,
        limit: 9,
      },
      false,
    );

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('location=Hyderabad'),
      expect.any(Object),
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('propertyType=VILLA'),
      expect.any(Object),
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('amenities=Swimming+Pool'),
      expect.any(Object),
    );
    expect(res.success).toBe(true);
    expect(res.data?.[0]?.amenities).toEqual(['Swimming Pool']);
  });
});
