import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingAdsAudiencePage } from '@/features/marketing/pages/MarketingDashboardPages';
import {
  advertisementService,
  computeAdvertisementStatus,
  MAX_BANNER_IMAGE_BYTES,
  validateBannerImageFile,
} from '@/features/marketing/services/advertisement.service';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

const STORAGE_KEY = 'estatehub_marketing_advertisements_v1';

function isoOffsetDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function buildTestProperty(
  id: string,
  title: string,
  city: string,
  price: number,
  listingStatus: Property['listingStatus'] = 'PUBLISHED',
): Property {
  return {
    id,
    title,
    slug: id,
    description: 'Verified showcase residence.',
    intent: 'BUY',
    category: 'VILLA',
    price,
    negotiable: true,
    priceHistory: [],
    city,
    locality: 'Prime Corridor',
    address: 'Plot 21',
    lat: 17.43,
    lng: 78.41,
    builtUpArea: 3000,
    carpetArea: 2600,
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
    images: ['https://example.com/approved-banner.jpg'],
    floorPlanUrl: 'https://example.com/plan.png',
    ownerId: 'seller-1',
    ownerName: 'Rajesh Owner',
    verificationStatus: 'VERIFIED',
    listingStatus,
    isFeatured: true,
    isTrending: false,
    isLuxury: true,
    viewsCount: 95,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-20',
  };
}

const TEST_PROPERTIES: Property[] = [
  buildTestProperty('prop-ad-1', 'Jubilee Crown Villa', 'Hyderabad', 32000000, 'PUBLISHED'),
  buildTestProperty('prop-ad-2', 'Koramangala Loft', 'Bengaluru', 18000000, 'PUBLISHED'),
  buildTestProperty('prop-ad-draft', 'Unpublished Draft Unit', 'Chennai', 9000000, 'DRAFT'),
];

describe('PR 096 – Advertisement and Banner Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ properties: TEST_PROPERTIES });
  });

  it('validates banner file type/size, computes statuses, and excludes expired/inactive ads from public display', async () => {
    expect(
      validateBannerImageFile({ name: 'hero.png', type: 'image/png', size: 1024 }),
    ).toBeNull();
    expect(
      validateBannerImageFile({
        name: 'huge.jpg',
        type: 'image/jpeg',
        size: MAX_BANNER_IMAGE_BYTES + 1,
      }),
    ).toMatch(/5 MB/i);
    expect(
      validateBannerImageFile({ name: 'bad.svg', type: 'image/svg+xml', size: 512 }),
    ).toMatch(/JPG, PNG, or WebP/i);

    expect(computeAdvertisementStatus(isoOffsetDays(-1), isoOffsetDays(10), true)).toBe('ACTIVE');
    expect(computeAdvertisementStatus(isoOffsetDays(2), isoOffsetDays(10), true)).toBe('SCHEDULED');
    expect(computeAdvertisementStatus(isoOffsetDays(-10), isoOffsetDays(-1), true)).toBe('EXPIRED');
    expect(computeAdvertisementStatus(isoOffsetDays(-1), isoOffsetDays(10), false)).toBe('INACTIVE');

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'ad-active',
          title: 'Active Hero Ad',
          description: 'Currently active homepage showcase banner.',
          propertyId: 'prop-ad-1',
          placement: 'HOME_HERO',
          bannerImageUrl: 'https://example.com/approved-banner.jpg',
          bannerFileName: 'approved-banner.jpg',
          startDate: isoOffsetDays(-1),
          endDate: isoOffsetDays(15),
          isActive: true,
          managedBy: 'Neha Marketing',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'ad-expired',
          title: 'Expired Holiday Ad',
          description: 'Should stay hidden from public display.',
          propertyId: 'prop-ad-2',
          placement: 'HOME_HERO',
          bannerImageUrl: 'https://example.com/approved-banner.jpg',
          bannerFileName: 'approved-banner.jpg',
          startDate: isoOffsetDays(-25),
          endDate: isoOffsetDays(-3),
          isActive: true,
          managedBy: 'Neha Marketing',
          createdAt: new Date().toISOString(),
        },
      ]),
    );

    const publicRes = await advertisementService.getPublicActiveAdvertisements('HOME_HERO', true);
    expect(publicRes.success).toBe(true);
    expect(publicRes.data?.items.map((a) => a.id)).toEqual(['ad-active']);
  });

  it('creates advertisement with banner preview, searches/filters, edits, toggles active status, and deletes', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'ad-1',
          title: 'Active Jubilee Showcase',
          description: 'Active luxury showcase banner in Hyderabad.',
          propertyId: 'prop-ad-1',
          placement: 'HOME_HERO',
          bannerImageUrl: 'https://example.com/approved-banner.jpg',
          bannerFileName: 'approved-banner.jpg',
          startDate: isoOffsetDays(-1),
          endDate: isoOffsetDays(12),
          isActive: true,
          managedBy: 'Neha Marketing',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'ad-exp',
          title: 'Expired Legacy Ad',
          description: 'Old expired campaign banner.',
          propertyId: 'prop-ad-2',
          placement: 'SEARCH_SIDEBAR',
          bannerImageUrl: 'https://example.com/approved-banner.jpg',
          bannerFileName: 'approved-banner.jpg',
          startDate: isoOffsetDays(-20),
          endDate: isoOffsetDays(-4),
          isActive: true,
          managedBy: 'Neha Marketing',
          createdAt: new Date().toISOString(),
        },
      ]),
    );

    render(
      <MemoryRouter>
        <Toaster />
        <MarketingAdsAudiencePage />
      </MemoryRouter>,
    );

    // Default excludes expired advertisements
    expect(await screen.findByText('Active Jubilee Showcase')).toBeInTheDocument();
    expect(screen.queryByText('Expired Legacy Ad')).not.toBeInTheDocument();

    // Filter to Expired Only reveals the expired ad
    fireEvent.change(screen.getByLabelText('Filter advertisement status'), {
      target: { value: 'EXPIRED' },
    });
    expect(await screen.findByText('Expired Legacy Ad')).toBeInTheDocument();
    expect(within(screen.getByTestId('advertisement-card-ad-exp')).getByText('Expired')).toBeInTheDocument();

    // Reset filter and create a scheduled advertisement targeting Koramangala Loft
    fireEvent.change(screen.getByLabelText('Filter advertisement status'), {
      target: { value: 'NON_EXPIRED' },
    });
    expect(await screen.findByText('Active Jubilee Showcase')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Create Advertisement/i }));
    const dialog = screen.getByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Advertisement Title'), {
      target: { value: 'Koramangala Spring Banner' },
    });
    fireEvent.change(within(dialog).getByLabelText('Advertisement Description'), {
      target: { value: 'Featured spring promotion for Koramangala Loft apartments.' },
    });
    fireEvent.change(within(dialog).getByLabelText('Target Property'), {
      target: { value: 'prop-ad-2' },
    });
    fireEvent.change(within(dialog).getByLabelText('Banner Placement'), {
      target: { value: 'SEARCH_SIDEBAR' },
    });
    fireEvent.change(within(dialog).getByLabelText('Advertisement Start Date'), {
      target: { value: isoOffsetDays(3) },
    });
    fireEvent.change(within(dialog).getByLabelText('Advertisement Expiry Date'), {
      target: { value: isoOffsetDays(20) },
    });

    // Live banner preview inside modal updates immediately
    expect(within(dialog).getByTestId('banner-preview-card')).toHaveTextContent(
      'Koramangala Spring Banner',
    );

    fireEvent.click(within(dialog).getByRole('button', { name: /Publish Advertisement/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Koramangala Spring Banner')).toBeInTheDocument();
    expect(screen.getByText('Scheduled')).toBeInTheDocument();

    // Filter by placement & search
    fireEvent.change(screen.getByLabelText('Filter advertisement placement'), {
      target: { value: 'SEARCH_SIDEBAR' },
    });
    fireEvent.change(screen.getByLabelText('Search advertisements'), {
      target: { value: 'Koramangala' },
    });
    await waitFor(() => {
      expect(screen.queryByText('Active Jubilee Showcase')).not.toBeInTheDocument();
      expect(screen.getByText('Koramangala Spring Banner')).toBeInTheDocument();
    });

    // Edit title
    fireEvent.click(
      screen.getByRole('button', { name: /Edit advertisement Koramangala Spring Banner/i }),
    );
    const editDialog = screen.getByRole('dialog');
    fireEvent.change(within(editDialog).getByLabelText('Advertisement Title'), {
      target: { value: 'Koramangala Updated Spotlight' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: /Save Advertisement/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Koramangala Updated Spotlight')).toBeInTheDocument();

    // Deactivate & reactivate
    fireEvent.click(
      screen.getByRole('button', { name: /Deactivate advertisement Koramangala Updated Spotlight/i }),
    );
    expect(await screen.findByText('Inactive')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Activate advertisement Koramangala Updated Spotlight/i }),
    );
    expect(await screen.findByText('Scheduled')).toBeInTheDocument();

    // Delete advertisement
    fireEvent.click(
      screen.getByRole('button', { name: /Delete advertisement Koramangala Updated Spotlight/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(screen.queryByText('Koramangala Updated Spotlight')).not.toBeInTheDocument();
    });
  });

  it('rejects unapproved media or non-published properties cleanly', async () => {
    const draftRes = await advertisementService.createAdvertisement(
      {
        title: 'Blocked Draft Banner',
        description: 'Attempting to promote an unpublished draft property.',
        propertyId: 'prop-ad-draft',
        placement: 'HOME_HERO',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(10),
        approvedMediaUrl: 'https://example.com/approved-banner.jpg',
      },
      true,
    );
    expect(draftRes.success).toBe(false);
    expect(draftRes.error).toMatch(/published/i);

    const unapprovedMediaRes = await advertisementService.createAdvertisement(
      {
        title: 'Blocked External URL',
        description: 'Attempting to bypass approved media check.',
        propertyId: 'prop-ad-1',
        placement: 'HOME_HERO',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(10),
        approvedMediaUrl: 'https://untrusted.example.com/random.png',
      },
      true,
    );
    expect(unapprovedMediaRes.success).toBe(false);
    expect(unapprovedMediaRes.error).toMatch(/approved/i);
  });

  it('delegates to backend advertisement endpoints when useMock is false', async () => {
    const getSpy = vi.spyOn(backendApiClient, 'get').mockResolvedValue({
      success: true,
      data: {
        items: [],
        count: 0,
        summary: {
          activeCount: 0,
          scheduledCount: 0,
          inactiveCount: 0,
          expiredCount: 0,
          totalNonExpired: 0,
        },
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
      data: { id: 'ad-1', removed: true },
      source: 'API',
    });

    await advertisementService.listAdvertisements({ placement: 'HOME_HERO', search: 'villa' }, false);
    await advertisementService.createAdvertisement(
      {
        title: 'API Banner Test',
        description: 'Banner submitted via real backend API client.',
        propertyId: 'prop-ad-1',
        placement: 'HOME_HERO',
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(15),
        approvedMediaUrl: 'https://example.com/approved-banner.jpg',
      },
      false,
    );
    await advertisementService.updateAdvertisement('ad-1', { isActive: false }, false);
    await advertisementService.deleteAdvertisement('ad-1', false);

    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/advertisements?placement=HOME_HERO&search=villa',
      { bypassMockGuard: true },
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/marketing/advertisements',
      expect.objectContaining({ title: 'API Banner Test', placement: 'HOME_HERO' }),
      { bypassMockGuard: true },
    );
    expect(patchSpy).toHaveBeenCalledWith(
      '/marketing/advertisements/ad-1',
      { isActive: false },
      { bypassMockGuard: true },
    );
    expect(deleteSpy).toHaveBeenCalledWith(
      '/marketing/advertisements/ad-1',
      { bypassMockGuard: true },
    );
  });
});
