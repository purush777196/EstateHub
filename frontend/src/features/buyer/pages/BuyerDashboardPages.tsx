import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Handshake,
  Heart,
  Home,
  MessageSquare,
  Search,
} from 'lucide-react';
import { PageHeader } from '@/components/common';
import { ActivityFeed, ChartCard, QuickActions, StatCard } from '@/components/dashboard';
import { EMICalculator } from '@/components/financial';
import { PropertyCard } from '@/components/property';
import { Badge, Button, Card, Input, ProgressBar, StatusBadge } from '@/components/ui';
import { BuyerEnquiries } from '@/features/buyer/components/BuyerEnquiries';
import { BuyerFavourites } from '@/features/buyer/components/BuyerFavourites';
import { BuyerOffers } from '@/features/buyer/components/BuyerOffers';
import { BuyerProfileSection } from '@/features/buyer/components/BuyerProfileSection';
import { BuyerPropertySearch } from '@/features/buyer/components/BuyerPropertySearch';
import { BuyerVisits } from '@/features/buyer/components/BuyerVisits';
import { PropertyComparison } from '@/features/buyer/components/PropertyComparison';
import { RecentlyViewedProperties } from '@/features/buyer/components/RecentlyViewedProperties';
import { MarketplacePage } from '@/pages/public/MarketplacePage';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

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
  const offers = usePropertyStore((s) => s.offers).filter((o) => o.status === 'ACCEPTED');
  return (
    <div className="space-y-6">
      <PageHeader title="Purchase Tracking" subtitle="Booking progress, documentation checklist, and payment milestones." />
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-4">
          <h3 className="font-bold">Milestone Checklist (Simulated)</h3>
          {[
            { label: 'Token Booking Confirmation', done: true },
            { label: 'Sale Agreement Legal Review', done: true },
            { label: 'Home Loan Sanction Letter', done: true },
            { label: 'Final Registration & Possession', done: false },
          ].map((m) => (
            <div key={m.label} className="flex items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className={`h-4 w-4 ${m.done ? 'text-[#059669]' : 'text-slate-300'}`} />
                {m.label}
              </span>
              <StatusBadge status={m.done ? 'COMPLETED' : 'PENDING'} />
            </div>
          ))}
        </Card>
        <Card className="space-y-3">
          <h3 className="font-bold">Accepted Purchase Deals ({offers.length})</h3>
          {offers.slice(0, 4).map((o) => (
            <div key={o.id} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/50">
              <p className="font-bold">{o.propertyTitle}</p>
              <p className="text-[#059669]">Agreed Amount: {formatINR(o.offerAmount)}</p>
            </div>
          ))}
        </Card>
      </div>
    </div>
  );
};

export const BuyerFinancialToolsPage: React.FC = () => {
  const [income, setIncome] = useState(180000);
  const [obligations, setObligations] = useState(25000);
  const affordableEmi = Math.max(0, Math.round(income * 0.45 - obligations));
  const estimatedLoan = useMemo(() => Math.round(affordableEmi * 115), [affordableEmi]);

  return (
    <div className="space-y-6">
      <PageHeader title="Financial & Affordability Tools" subtitle="Plan home loans, EMIs, and realistic property budgets." />
      <div className="grid gap-6 lg:grid-cols-2">
        <EMICalculator />
        <Card className="space-y-4">
          <h3 className="font-bold">Affordability &amp; Budget Estimator</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium">
              Monthly Net Income (INR)
              <Input type="number" value={income} onChange={(e) => setIncome(Number(e.target.value) || 0)} className="mt-1" />
            </label>
            <label className="text-xs font-medium">
              Existing Monthly EMIs (INR)
              <Input type="number" value={obligations} onChange={(e) => setObligations(Number(e.target.value) || 0)} className="mt-1" />
            </label>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <p className="text-xs text-slate-500">Comfortable Monthly EMI Capacity (45% DTI)</p>
            <p className="text-lg font-bold text-[#059669]">Rs. {affordableEmi.toLocaleString('en-IN')}/mo</p>
            <p className="mt-2 text-xs text-slate-500">Estimated Loan Eligibility (20 yrs @ 8.5%)</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">{formatINR(estimatedLoan)}</p>
          </div>
        </Card>
      </div>
    </div>
  );
};

export const BuyerSettingsPage: React.FC = () => <BuyerProfileSection />;
