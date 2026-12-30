import { describe, expect, it, beforeEach } from 'vitest';
import { DEMO_PROPERTIES, DEMO_PROJECTS } from '@/data/properties';
import {
  DEMO_BUYERS,
  DEMO_SELLERS,
  DEMO_TENANTS,
  DEMO_OWNERS,
  DEMO_AGENTS,
  DEMO_BUILDERS,
} from '@/data/users';
import {
  DEMO_ENQUIRIES,
  DEMO_VISITS,
  DEMO_OFFERS,
  DEMO_RENTAL_APPLICATIONS,
  DEMO_RENTAL_AGREEMENTS,
  DEMO_MAINTENANCE_REQUESTS,
  DEMO_VERIFICATION_REQUESTS,
  DEMO_LEGAL_DOCUMENTS,
} from '@/data/workflows';
import {
  DEMO_TRANSACTIONS,
  DEMO_CAMPAIGNS,
  DEMO_NOTIFICATIONS,
  DEMO_AUDIT_LOGS,
} from '@/data/operations';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import { useThemeStore } from '@/store/themeStore';
import { buyerProfileFormSchema, buyerProfileService } from '@/features/buyer/services/buyerProfileService';
import {
  calculateEMI,
  calculateRentalYield,
  canTransitionListing,
  canTransitionMaintenance,
  canTransitionOffer,
  canTransitionRentalApp,
  canTransitionVisit,
  formatINR,
} from '@/utils';

describe('EstateHub Mock Data Consistency & Utilities', () => {
  it('contains exact required mock dataset counts', () => {
    expect(DEMO_PROPERTIES).toHaveLength(50);
    expect(DEMO_BUYERS).toHaveLength(20);
    expect(DEMO_SELLERS).toHaveLength(15);
    expect(DEMO_TENANTS).toHaveLength(15);
    expect(DEMO_OWNERS).toHaveLength(10);
    expect(DEMO_AGENTS).toHaveLength(15);
    expect(DEMO_BUILDERS).toHaveLength(10);
    expect(DEMO_PROJECTS).toHaveLength(15);
    expect(DEMO_ENQUIRIES).toHaveLength(50);
    expect(DEMO_VISITS).toHaveLength(30);
    expect(DEMO_OFFERS).toHaveLength(30);
    expect(DEMO_RENTAL_APPLICATIONS).toHaveLength(30);
    expect(DEMO_RENTAL_AGREEMENTS).toHaveLength(20);
    expect(DEMO_MAINTENANCE_REQUESTS).toHaveLength(30);
    expect(DEMO_TRANSACTIONS).toHaveLength(50);
    expect(DEMO_VERIFICATION_REQUESTS).toHaveLength(25);
    expect(DEMO_LEGAL_DOCUMENTS).toHaveLength(25);
    expect(DEMO_CAMPAIGNS).toHaveLength(15);
    expect(DEMO_NOTIFICATIONS).toHaveLength(30);
    expect(DEMO_AUDIT_LOGS).toHaveLength(30);
  });

  it('formats Indian currency accurately', () => {
    expect(formatINR(2500000)).toBe('Rs. 25 Lakh');
    expect(formatINR(15000000)).toBe('Rs. 1.50 Crore');
    expect(formatINR(25000, 'RENT')).toBe('Rs. 25,000/month');
  });

  it('calculates EMI and Rental Yield deterministically', () => {
    const emi = calculateEMI(5000000, 8.5, 20);
    expect(emi.monthlyEmi).toBeGreaterThan(40000);
    expect(emi.totalInterest).toBeGreaterThan(0);

    const yieldRes = calculateRentalYield(10000000, 35000, 60000);
    expect(yieldRes.grossYieldPercent).toBe(4.2);
    expect(yieldRes.netYieldPercent).toBe(3.6);
  });

  it('enforces valid status transitions and rejects invalid transitions', () => {
    expect(canTransitionListing('DRAFT', 'PENDING_APPROVAL')).toBe(true);
    expect(canTransitionListing('DRAFT', 'PUBLISHED')).toBe(false);
    expect(canTransitionVisit('REQUESTED', 'CONFIRMED')).toBe(true);
    expect(canTransitionVisit('COMPLETED', 'REQUESTED')).toBe(false);
    expect(canTransitionRentalApp('SUBMITTED', 'UNDER_REVIEW')).toBe(true);
    expect(canTransitionMaintenance('OPEN', 'RESOLVED')).toBe(false);
    expect(canTransitionOffer('SUBMITTED', 'UNDER_REVIEW')).toBe(true);
  });
});

describe('Cross-Dashboard Workflows & Stores', () => {
  beforeEach(() => {
    useAuthStore.getState().loginAsRole('BUYER');
  });

  it('switches demo roles, toggles theme, favourites, compare, and notifications', () => {
    const user = useAuthStore.getState().loginAsRole('FINANCE_MANAGER');
    expect(user.role).toBe('FINANCE_MANAGER');

    const initialTheme = useThemeStore.getState().theme;
    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().theme).not.toBe(initialTheme);

    const added = usePreferenceStore.getState().toggleSavedProperty('prop-020');
    expect(added).toBe(true);
    const cmp = usePreferenceStore.getState().toggleCompareProperty('prop-020');
    expect(cmp.added).toBe(true);

    const beforeUnread = useNotificationStore.getState().unreadCount();
    useNotificationStore.getState().markAllAsRead();
    expect(useNotificationStore.getState().unreadCount()).toBe(0);
    expect(beforeUnread).toBeGreaterThan(0);
  });

  it('runs end-to-end cross-dashboard workflows cleanly', () => {
    const store = usePropertyStore.getState();

    // Workflow 1: Buyer enquiry -> Seller response
    const enqRes = store.createEnquiry({
      propertyId: 'prop-001',
      buyerId: 'buyer-001',
      buyerName: 'Aarav Reddy',
      buyerEmail: 'aarav@estatehub.demo',
      message: 'Is covered parking included?',
    });
    expect(enqRes.ok).toBe(true);
    const replyRes = store.respondToEnquiry(enqRes.data!.id, 'Yes, 2 covered slots included.');
    expect(replyRes.ok).toBe(true);
    expect(replyRes.data?.status).toBe('RESPONDED');

    // Workflow 2: Buyer visit -> Seller confirm
    const visitRes = store.scheduleVisit({
      propertyId: 'prop-001',
      buyerId: 'buyer-001',
      buyerName: 'Aarav Reddy',
      scheduledDate: '2027-02-01',
      timeSlot: '10:30 AM',
      visitType: 'IN_PERSON',
    });
    expect(visitRes.ok).toBe(true);
    const confirmVisit = store.transitionVisitStatus(visitRes.data!.id, 'CONFIRMED');
    expect(confirmVisit.ok).toBe(true);

    // Workflow 3 & 11: Seller creates draft -> submits -> Verification verifies -> Admin publishes
    const propRes = store.createProperty(
      {
        title: 'Test Sky Penthouse Vijayawada',
        description: 'Demo unit',
        intent: 'BUY',
        category: 'APARTMENT',
        price: 9500000,
        negotiable: true,
        city: 'Vijayawada',
        locality: 'Benz Circle',
        address: 'Benz Circle, Vijayawada',
        lat: 16.5062,
        lng: 80.648,
        builtUpArea: 2100,
        carpetArea: 1700,
        areaUnit: 'SQ_FT',
        bedrooms: 3,
        bathrooms: 3,
        balconies: 2,
        floorNumber: 8,
        totalFloors: 14,
        parkingSpaces: 2,
        furnishing: 'SEMI_FURNISHED',
        constructionStatus: 'READY_TO_MOVE',
        propertyAgeYears: 0,
        facing: 'East',
        amenities: ['Clubhouse'],
        nearbyAmenities: [],
        images: ['/images/property-fallback.svg'],
        floorPlanUrl: '/images/floorplan-fallback.svg',
        ownerId: 'seller-001',
        ownerName: 'Seller One',
        verificationStatus: 'PENDING',
        listingStatus: 'DRAFT',
        isFeatured: false,
        isLuxury: false,
        isTrending: false,
      },
      false,
    );
    expect(propRes.ok).toBe(true);
    const propId = propRes.data!.id;
    expect(store.transitionListingStatus(propId, 'PUBLISHED', 'Seller', 'SELLER').ok).toBe(false);
    expect(store.transitionListingStatus(propId, 'PENDING_APPROVAL', 'Seller', 'SELLER').ok).toBe(true);
    expect(store.transitionListingStatus(propId, 'APPROVED', 'Admin', 'SUPER_ADMIN').ok).toBe(true);
    expect(store.transitionListingStatus(propId, 'PUBLISHED', 'Admin', 'SUPER_ADMIN').ok).toBe(true);

    // Workflow 5 & 6: Tenant maintenance + rent payment -> Finance ledger
    const mntRes = store.createMaintenanceRequest({
      propertyId: 'prop-002',
      tenantId: 'tenant-001',
      tenantName: 'Tenant Demo',
      category: 'PLUMBING',
      priority: 'HIGH',
      title: 'Leakage near sink',
      description: 'Pipe joint dripping',
    });
    expect(mntRes.ok).toBe(true);
    expect(store.transitionMaintenanceStatus(mntRes.data!.id, 'RESOLVED').ok).toBe(false);
    expect(store.transitionMaintenanceStatus(mntRes.data!.id, 'ASSIGNED', 'Vendor').ok).toBe(true);

    const payRes = store.recordSimulatedPayment({
      type: 'RENT',
      propertyId: 'prop-002',
      propertyTitle: 'Demo Rental',
      payerId: 'tenant-001',
      payerName: 'Tenant Demo',
      payeeId: 'owner-001',
      payeeName: 'Owner Demo',
      amount: 25000,
      paymentMethod: 'UPI',
      description: 'Jan 2027 Rent',
    });
    expect(payRes.ok).toBe(true);
  });

  it('validates and persists buyer profile & preferences in demo mode', async () => {
    const invalid = buyerProfileFormSchema.safeParse({
      fullName: 'A',
      phone: '123',
      city: 'V',
      address: 'No',
      preferredPropertyType: 'APARTMENT',
      preferredLocation: 'Vijayawada',
      budgetMin: 10000000,
      budgetMax: 5000000,
      preferredBedrooms: 3,
      preferredFurnishing: 'FURNISHED',
    });
    expect(invalid.success).toBe(false);

    const updateRes = await buyerProfileService.updateProfile({
      fullName: 'Aarav Reddy Updated',
      phone: '+91 98480 99887',
      city: 'Hyderabad',
      address: 'Jubilee Hills Road 10',
      preferredPropertyType: 'VILLA',
      preferredLocation: 'Hyderabad',
      budgetMin: 8000000,
      budgetMax: 25000000,
      preferredBedrooms: 4,
      preferredFurnishing: 'FURNISHED',
    });
    expect(updateRes.success).toBe(true);
    expect(useAuthStore.getState().currentUser?.name).toBe('Aarav Reddy Updated');
    expect(usePreferenceStore.getState().budgetMax).toBe(25000000);
  });
});
