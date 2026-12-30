import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PropertyCard } from '@/components/property';
import { DEMO_PROPERTIES } from '@/data/properties';
import { PropertyComparison } from '@/features/buyer/components/PropertyComparison';
import {
  addUniqueCompareId,
  buildComparisonRows,
  normalizeAreaToSqFt,
  normalizePriceInr,
} from '@/features/buyer/utils/comparisonUtils';
import { propertyService } from '@/services';
import { usePreferenceStore } from '@/store/preferenceStore';
import type { Property } from '@/types';

function makeProperty(overrides: Partial<Property> = {}): Property {
  return {
    ...DEMO_PROPERTIES[0],
    id: 'cmp-1',
    title: 'Alpha Towers',
    intent: 'BUY',
    price: 9000000,
    city: 'Hyderabad',
    locality: 'Jubilee Hills',
    builtUpArea: 1800,
    areaUnit: 'SQ_FT',
    bedrooms: 3,
    bathrooms: 3,
    furnishing: 'SEMI_FURNISHED',
    amenities: ['Clubhouse', 'Swimming Pool'],
    ...overrides,
  };
}

describe('PR 005 – Property Comparison Utilities & Buyer UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    usePreferenceStore.setState({
      comparePropertyIds: [],
    });
  });

  it('normalizes area units and prices, prevents duplicates, and highlights differences', () => {
    expect(normalizeAreaToSqFt(200, 'SQ_YARDS')).toBe(1800);
    expect(normalizeAreaToSqFt(1, 'ACRES')).toBe(43560);
    expect(normalizePriceInr(30000, 'RENT', true)).toBe(360000);

    const dupCheck = addUniqueCompareId(['p1', 'p2'], 'p1');
    expect(dupCheck.added).toBe(false);
    expect(dupCheck.duplicate).toBe(true);
    expect(dupCheck.nextIds).toEqual(['p1', 'p2']);

    const limitCheck = addUniqueCompareId(['p1', 'p2', 'p3', 'p4'], 'p5');
    expect(limitCheck.added).toBe(false);
    expect(limitCheck.limitReached).toBe(true);

    const propA = makeProperty({
      id: 'cmp-a',
      builtUpArea: 1800,
      areaUnit: 'SQ_FT',
      amenities: ['Swimming Pool', 'Clubhouse'],
    });
    const propB = makeProperty({
      id: 'cmp-b',
      title: 'Beta Villa',
      price: 15000000,
      builtUpArea: 200,
      areaUnit: 'SQ_YARDS',
      bedrooms: 4,
      furnishing: 'FURNISHED',
      amenities: ['Clubhouse', 'Swimming Pool'],
    });

    const rows = buildComparisonRows([propA, propB]);
    const rowByKey = Object.fromEntries(rows.map((r) => [r.key, r]));

    expect(rowByKey.area.isDifferent).toBe(false);
    expect(rowByKey.amenities.isDifferent).toBe(false);
    expect(rowByKey.price.isDifferent).toBe(true);
    expect(rowByKey.bedrooms.isDifferent).toBe(true);
    expect(rowByKey.furnishing.isDifferent).toBe(true);
    expect(rowByKey.location.isDifferent).toBe(false);
    expect(rowByKey.bathrooms.isDifferent).toBe(false);
  });

  it('toggles CompareButton on PropertyCard and enforces max 4 property limit', async () => {
    usePreferenceStore.setState({
      comparePropertyIds: ['prop-001', 'prop-002', 'prop-003', 'prop-004'],
    });

    const fifthProperty = DEMO_PROPERTIES.find((p) => p.id === 'prop-005')!;
    const firstProperty = DEMO_PROPERTIES.find((p) => p.id === 'prop-001')!;

    render(
      <MemoryRouter>
        <PropertyCard property={firstProperty} />
        <PropertyCard property={fifthProperty} />
        <Toaster />
      </MemoryRouter>,
    );

    const fifthButton = screen.getByRole('button', { name: /^Compare property$/i });
    fireEvent.click(fifthButton);

    expect(await screen.findByText(/up to 4 properties/i)).toBeInTheDocument();
    expect(usePreferenceStore.getState().comparePropertyIds).toHaveLength(4);

    const firstButton = screen.getByRole('button', { name: /Remove from comparison/i });
    fireEvent.click(firstButton);

    await waitFor(() => {
      expect(usePreferenceStore.getState().comparePropertyIds).not.toContain('prop-001');
    });
  });

  it('renders comparison table, filters differences, removes individual property, and clears comparison', async () => {
    usePreferenceStore.setState({
      comparePropertyIds: ['prop-001', 'prop-003'],
    });

    render(
      <MemoryRouter>
        <PropertyComparison />
        <Toaster />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('comparison-count')).toHaveTextContent('2 / 4 Selected');
    expect(screen.getByRole('table', { name: /Property comparison table/i })).toBeInTheDocument();
    expect(screen.getByText('Price')).toBeInTheDocument();
    expect(screen.getByText('Location')).toBeInTheDocument();
    expect(screen.getByText('Area (Built-Up)')).toBeInTheDocument();
    expect(screen.getByText('Bedrooms')).toBeInTheDocument();
    expect(screen.getByText('Bathrooms')).toBeInTheDocument();
    expect(screen.getByText('Furnishing')).toBeInTheDocument();
    expect(screen.getByText('Amenities')).toBeInTheDocument();

    const diffToggle = screen.getByRole('button', { name: /Differences Only/i });
    fireEvent.click(diffToggle);
    expect(screen.getByRole('button', { name: /Show All Attributes/i })).toBeInTheDocument();

    const removeButtons = screen.getAllByRole('button', { name: /from comparison/i });
    fireEvent.click(removeButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('comparison-count')).toHaveTextContent('1 / 4 Selected');
    });

    fireEvent.click(screen.getByRole('button', { name: /Clear Comparison/i }));

    await waitFor(() => {
      expect(screen.getByText(/No properties selected for comparison/i)).toBeInTheDocument();
    });
  });

  it('reuses GET /api/properties/:id via propertyService.getPropertyById when mock mode is off', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            id: 'api-cmp-1',
            title: 'Skyline Penthouse',
            slug: 'skyline-penthouse',
            description: 'Penthouse suite',
            listingType: 'SALE',
            category: 'APARTMENT',
            status: 'PUBLISHED',
            price: 19500000,
            builtUpArea: 2400,
            areaUnit: 'SQ_FT',
            bedrooms: 4,
            bathrooms: 4,
            furnishing: 'FURNISHED',
            addressLine: 'Banjara Hills, Hyderabad',
            location: { city: 'Hyderabad', locality: 'Banjara Hills' },
            images: [{ url: '/images/property-fallback.svg' }],
            amenities: [{ amenity: { name: 'Swimming Pool' } }],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await propertyService.getPropertyById('api-cmp-1', false);

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/properties/api-cmp-1'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(res.success).toBe(true);
    expect(res.data?.title).toBe('Skyline Penthouse');
    expect(res.data?.amenities).toEqual(['Swimming Pool']);
  });
});
