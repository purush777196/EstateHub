import React, { lazy, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Calendar,
  Handshake,
  Heart,
  Home,
  MessageSquare,
  Search,
} from 'lucide-react';
import { PageHeader } from '@/components/common';
import { ActivityFeed, ChartCard, QuickActions, StatCard } from '@/components/dashboard';
import { PropertyCard } from '@/components/property';
import { Badge, Button, Card, ProgressBar } from '@/components/ui';
import { RecentlyViewedProperties } from '@/features/buyer/components/RecentlyViewedProperties';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';

const AffordabilityCalculator = lazy(() =>
  import('@/features/buyer/components/AffordabilityCalculator').then((m) => ({
    default: m.AffordabilityCalculator,
  })),
);
const BuyerEnquiries = lazy(() =>
  import('@/features/buyer/components/BuyerEnquiries').then((m) => ({
    default: m.BuyerEnquiries,
  })),
);
const BuyerFavourites = lazy(() =>
  import('@/features/buyer/components/BuyerFavourites').then((m) => ({
    default: m.BuyerFavourites,
  })),
);
const BuyerOffers = lazy(() =>
  import('@/features/buyer/components/BuyerOffers').then((m) => ({
    default: m.BuyerOffers,
  })),
);
const BuyerProfileSection = lazy(() =>
  import('@/features/buyer/components/BuyerProfileSection').then((m) => ({
    default: m.BuyerProfileSection,
  })),
);
const BuyerPropertySearch = lazy(() =>
  import('@/features/buyer/components/BuyerPropertySearch').then((m) => ({
    default: m.BuyerPropertySearch,
  })),
);
const BuyerVisits = lazy(() =>
  import('@/features/buyer/components/BuyerVisits').then((m) => ({
    default: m.BuyerVisits,
  })),
);
const EMICalculator = lazy(() =>
  import('@/features/buyer/components/EMICalculator').then((m) => ({
    default: m.EMICalculator,
  })),
);
const PropertyComparison = lazy(() =>
  import('@/features/buyer/components/PropertyComparison').then((m) => ({
    default: m.PropertyComparison,
  })),
);
const PurchaseHistory = lazy(() =>
  import('@/features/buyer/components/PurchaseHistory').then((m) => ({
    default: m.PurchaseHistory,
  })),
);
const PurchaseTracker = lazy(() =>
  import('@/features/buyer/components/PurchaseTracker').then((m) => ({
    default: m.PurchaseTracker,
  })),
);
const MarketplacePage = lazy(() =>
  import('@/pages/public/MarketplacePage').then((m) => ({
    default: m.MarketplacePage,
  })),
);

export const BuyerOverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.currentUser);
  const { savedPropertyIds } = usePreferenceStore();
  const { properties, enquiries, visits, offers } = usePropertyStore();

  const buyerEnquiries = enquiries.slice(0, 6);
  const buyerVisits = visits.slice(0, 6);
  const buyerOffers = offers.slice(0, 6);
  const recommended = properties.filter((p) => p.listingStatus === 'PUBLISHED').slice(0, 3);

  const priceTrendData = [
    { month: 'Jul', avgPriceLakh: 78 },
    { month: 'Aug', avgPriceLakh: 80 },
    { month: 'Sep', avgPriceLakh: 81 },
    { month: 'Oct', avgPriceLakh: 83 },
    { month: 'Nov', avgPriceLakh: 85 },
    { month: 'Dec', avgPriceLakh: 87 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Buyer Command Center`}
        subtitle={`Personalized property discovery & tracking for ${currentUser?.name ?? 'Buyer'}.`}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Saved Properties" value={savedPropertyIds.length} trend="+2 this week" icon={<Heart className="h-5 w-5" />} />
        <StatCard title="Active Enquiries" value={buyerEnquiries.length} subtitle="Responses tracked" icon={<MessageSquare className="h-5 w-5" />} accent="gold" />
        <StatCard title="Scheduled Visits" value={buyerVisits.filter((v) => v.status !== 'CANCELLED').length} subtitle="Upcoming tours" icon={<Calendar className="h-5 w-5" />} accent="navy" />
        <StatCard title="Submitted Offers" value={buyerOffers.length} subtitle="In negotiation" icon={<Handshake className="h-5 w-5" />} accent="amber" />
      </div>

      <QuickActions
        actions={[
          { label: 'Discover Properties', icon: <Search className="h-4 w-4" />, variant: 'secondary', onClick: () => navigate('/buyer/discover') },
          { label: 'Compare Shortlist', icon: <ArrowLeftRight className="h-4 w-4" />, onClick: () => navigate('/buyer/compare') },
          { label: 'Schedule Visit', icon: <Calendar className="h-4 w-4" />, onClick: () => navigate('/buyer/visits') },
          { label: 'EMI & Affordability', icon: <Home className="h-4 w-4" />, onClick: () => navigate('/buyer/financial-tools') },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Target Market Price Index (Rs. Lakh Avg)"
          subtitle="Simulated 6-month trend across preferred cities"
          type="line"
          data={priceTrendData}
          xKey="month"
          series={[{ key: 'avgPriceLakh', label: 'Avg Price (Lakh)', color: '#059669' }]}
        />
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 dark:text-white">Purchase Readiness Progress</h3>
            <Badge variant="success">Stage 3 of 4</Badge>
          </div>
          <ProgressBar value={75} label="Loan Pre-Approval & Shortlisting (Simulated)" />
          <ActivityFeed
            items={buyerVisits.slice(0, 3).map((v) => ({
              id: v.id,
              title: v.propertyTitle,
              subtitle: `${v.scheduledDate} at ${v.timeSlot}`,
              time: v.propertyCity,
              status: v.status,
            }))}
          />
        </Card>
      </div>

      <div className="space-y-3">
        <h3 className="font-display text-lg font-bold">Recommended For You</h3>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {recommended.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      </div>

      <RecentlyViewedProperties />
    </div>
  );
};

export const BuyerDiscoverPage: React.FC = () => {
  const [showFullMarketplace, setShowFullMarketplace] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discover Sale Properties"
        subtitle="Search published sale properties by title, city, or locality."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFullMarketplace((v) => !v)}
          >
            {showFullMarketplace ? 'Back to Quick Sale Search' : 'Advanced Filters & Map'}
          </Button>
        }
      />
      {showFullMarketplace ? (
        <MarketplacePage
          title="Full Property Marketplace"
          subtitle="Filter across Buy, Rent & Commercial listings with Grid, List, and Map views."
        />
      ) : (
        <BuyerPropertySearch />
      )}
    </div>
  );
};

export const BuyerSavedPage: React.FC = () => <BuyerFavourites />;

export const BuyerComparePage: React.FC = () => <PropertyComparison />;

export const BuyerEnquiriesPage: React.FC = () => <BuyerEnquiries />;

export const BuyerVisitsPage: React.FC = () => <BuyerVisits />;

export const BuyerOffersPage: React.FC = () => <BuyerOffers />;

export const BuyerPurchasesPage: React.FC = () => {
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <PurchaseTracker
        selectedPurchaseId={selectedPurchaseId}
        onSelectPurchase={setSelectedPurchaseId}
      />
      <PurchaseHistory onSelectPurchase={setSelectedPurchaseId} />
    </div>
  );
};

export const BuyerFinancialToolsPage: React.FC = () => (
  <div className="space-y-6">
    <PageHeader
      title="Financial & Affordability Tools"
      subtitle="Estimate EMIs, down payments, total interest, and home loan eligibility."
    />
    <div className="grid gap-6 lg:grid-cols-2">
      <EMICalculator />
      <AffordabilityCalculator />
    </div>
  </div>
);

export const BuyerSettingsPage: React.FC = () => <BuyerProfileSection />;
