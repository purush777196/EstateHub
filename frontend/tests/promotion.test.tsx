import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarketingFeaturedPromosPage } from '@/features/marketing/pages/MarketingDashboardPages';
import {
  calculateDiscountPreview,
  computePromotionStatus,
  promotionService,
} from '@/features/marketing/services/promotion.service';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';

const STORAGE_KEY = 'estatehub_marketing_promotions_v1';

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
): Property {
  return {
    id,
    title,
    slug: id,
    description: 'Verified showcase listing.',
    intent: 'BUY',
    category: 'VILLA',
    price,
    negotiable: true,
    priceHistory: [],
    city,
    locality: 'Prime Sector',
    address: 'Plot 12',
    lat: 17.43,
    lng: 78.41,
    builtUpArea: 2800,
    carpetArea: 2400,
    areaUnit: 'SQ_FT',
    bedrooms: 3,
    bathrooms: 3,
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
    images: ['https://example.com/prop.jpg'],
    floorPlanUrl: 'https://example.com/plan.png',
    ownerId: 'seller-1',
    ownerName: 'Rajesh Owner',
    verificationStatus: 'VERIFIED',
    listingStatus: 'PUBLISHED',
    isFeatured: false,
    isTrending: false,
    isLuxury: false,
    viewsCount: 50,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-20',
  };
}

const TEST_PROPERTIES: Property[] = [
  buildTestProperty('prop-promo-1', 'Greenfield Grand Villa', 'Hyderabad', 10000000),
  buildTestProperty('prop-promo-2', 'Whitefield Compact 2BHK', 'Bengaluru', 4000000),
];

describe('PR 095 – Promotional Offer Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('MARKETING_MANAGER');
    usePropertyStore.setState({ properties: TEST_PROPERTIES });
  });

  it('calculates INR percentage & fixed discounts, detects over-cap amounts, and computes status badges', () => {
    expect(calculateDiscountPreview(10000000, 'PERCENTAGE', 10)).toMatchObject({
      baseAmount: 10000000,
      discountAmount: 1000000,
      finalAmount: 9000000,
      savingsPercent: 10,
      exceedsBaseAmount: false,
    });

    expect(calculateDiscountPreview(4000000, 'FIXED_AMOUNT', 5000000)).toMatchObject({
      exceedsBaseAmount: true,
      finalAmount: 0,
    });

    expect(computePromotionStatus(isoOffsetDays(-1), isoOffsetDays(10), true)).toBe('ACTIVE');
    expect(computePromotionStatus(isoOffsetDays(2), isoOffsetDays(10), true)).toBe('SCHEDULED');
    expect(computePromotionStatus(isoOffsetDays(-10), isoOffsetDays(-1), true)).toBe('EXPIRED');
    expect(computePromotionStatus(isoOffsetDays(-1), isoOffsetDays(10), false)).toBe('INACTIVE');
  });

  it('creates, previews INR discount, edits, filters, activates/deactivates promotions, and excludes expired by default', async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          id: 'promo-active-1',
          title: 'Active Monsoon Offer',
          description: 'Flat INR 2 Lakh closing credit on select homes.',
          promoCode: 'MONSOON2L',
          discountType: 'FIXED_AMOUNT',
          discountValue: 200000,
          eligibilityScope: 'ALL_PUBLISHED',
          eligiblePropertyIds: [],
          startDate: isoOffsetDays(-1),
          endDate: isoOffsetDays(15),
          isActive: true,
          managedBy: 'Neha Marketing',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'promo-expired-1',
          title: 'Expired Summer Discount',
          description: 'Old expired promotion excluded by default.',
          promoCode: 'SUMMEROLD',
          discountType: 'PERCENTAGE',
          discountValue: 5,
          eligibilityScope: 'ALL_PUBLISHED',
          eligiblePropertyIds: [],
          startDate: isoOffsetDays(-30),
          endDate: isoOffsetDays(-5),
          isActive: true,
          managedBy: 'Neha Marketing',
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

    // Default listing shows Active promotion and excludes Expired
    expect(await screen.findByText('Active Monsoon Offer')).toBeInTheDocument();
    expect(screen.queryByText('Expired Summer Discount')).not.toBeInTheDocument();

    // Filter to Expired Only reveals the expired offer
    fireEvent.change(screen.getByLabelText('Filter promotion status'), {
      target: { value: 'EXPIRED' },
    });
    expect(await screen.findByText('Expired Summer Discount')).toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();

    // Reset filter and create a targeted Scheduled promotion with live INR discount preview
    fireEvent.change(screen.getByLabelText('Filter promotion status'), {
      target: { value: 'NON_EXPIRED' },
    });
    expect(await screen.findByText('Active Monsoon Offer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Create Promotion/i }));
    fireEvent.change(screen.getByLabelText('Promotion Title'), {
      target: { value: 'Diwali Villa Privilege' },
    });
    fireEvent.change(screen.getByLabelText('Promo Code'), {
      target: { value: 'DIWALI15' },
    });
    fireEvent.change(screen.getByLabelText('Promotion Description'), {
      target: { value: 'Special 15% fee discount for Diwali villa bookings.' },
    });
    fireEvent.change(screen.getByLabelText('Discount Value'), {
      target: { value: '15' },
    });
    fireEvent.change(screen.getByLabelText('Property Eligibility Scope'), {
      target: { value: 'SPECIFIC_PROPERTIES' },
    });
    fireEvent.click(screen.getByLabelText('Eligible property Greenfield Grand Villa'));
    fireEvent.change(screen.getByLabelText('Promotion Start Date'), {
      target: { value: isoOffsetDays(3) },
    });
    fireEvent.change(screen.getByLabelText('Promotion Expiry Date'), {
      target: { value: isoOffsetDays(20) },
    });

    // Live INR discount preview reflects 15% on 1 Cr = 15 Lakh
    expect(screen.getByTestId('discount-preview-card')).toHaveTextContent(/15% effective savings/i);

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /^Create Promotion$/i }));

    expect(await screen.findByText('Diwali Villa Privilege')).toBeInTheDocument();
    expect(screen.getByText('Scheduled')).toBeInTheDocument();

    // Search filter narrows down to Diwali offer
    fireEvent.change(screen.getByLabelText('Search promotions'), {
      target: { value: 'Diwali' },
    });
    await waitFor(() => {
      expect(screen.queryByText('Active Monsoon Offer')).not.toBeInTheDocument();
      expect(screen.getByText('Diwali Villa Privilege')).toBeInTheDocument();
    });

    // Edit promotion title
    fireEvent.click(screen.getByRole('button', { name: /Edit promotion Diwali Villa Privilege/i }));
    fireEvent.change(screen.getByLabelText('Promotion Title'), {
      target: { value: 'Extended Diwali Privilege' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Promotion/i }));
    expect(await screen.findByText('Extended Diwali Privilege')).toBeInTheDocument();

    // Deactivate & reactivate promotion
    fireEvent.click(
      screen.getByRole('button', { name: /Deactivate promotion Extended Diwali Privilege/i }),
    );
    expect(await screen.findByText('Inactive')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Activate promotion Extended Diwali Privilege/i }),
    );
    expect(await screen.findByText('Scheduled')).toBeInTheDocument();
  });

  it('prevents fixed-amount discounts exceeding eligible property prices', async () => {
    const res = await promotionService.createPromotion(
      {
        title: 'Excessive Fixed Discount',
        description: 'Attempting discount larger than the 40 Lakh Whitefield flat.',
        promoCode: 'OVERCAP',
        discountType: 'FIXED_AMOUNT',
        discountValue: 4500000,
        eligibilityScope: 'SPECIFIC_PROPERTIES',
        eligiblePropertyIds: ['prop-promo-2'],
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(10),
      },
      true,
    );

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/cannot exceed/i);
  });

  it('delegates to backend promotional offer endpoints when useMock is false', async () => {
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

    await promotionService.listPromotions({ status: 'ACTIVE', search: 'festive' }, false);
    await promotionService.createPromotion(
      {
        title: 'API Promo Offer',
        description: 'Valid offer sent to backend API.',
        promoCode: 'APIPROMO',
        discountType: 'PERCENTAGE',
        discountValue: 12,
        eligibilityScope: 'ALL_PUBLISHED',
        eligiblePropertyIds: [],
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(15),
      },
      false,
    );
    await promotionService.updatePromotion(
      'promo-1',
      {
        title: 'Updated API Offer',
        description: 'Updated description sent to API.',
        promoCode: 'APIPROMO',
        discountType: 'PERCENTAGE',
        discountValue: 15,
        eligibilityScope: 'ALL_PUBLISHED',
        eligiblePropertyIds: [],
        startDate: isoOffsetDays(0),
        endDate: isoOffsetDays(20),
      },
      false,
    );
    await promotionService.togglePromotionStatus('promo-1', false, false);

    expect(getSpy).toHaveBeenCalledWith(
      '/marketing/promotions?status=ACTIVE&search=festive',
      { bypassMockGuard: true },
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/marketing/promotions',
      expect.objectContaining({ title: 'API Promo Offer', discountValue: 12 }),
      { bypassMockGuard: true },
    );
    expect(patchSpy).toHaveBeenCalledWith(
      '/marketing/promotions/promo-1',
      expect.objectContaining({ title: 'Updated API Offer', discountValue: 15 }),
      { bypassMockGuard: true },
    );
    expect(patchSpy).toHaveBeenCalledWith(
      '/marketing/promotions/promo-1/status',
      { isActive: false },
      { bypassMockGuard: true },
    );
  });
});
