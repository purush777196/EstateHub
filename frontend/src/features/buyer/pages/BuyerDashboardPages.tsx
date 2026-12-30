import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Handshake,
  Heart,
  Home,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ActivityFeed, ChartCard, DataTable, QuickActions, StatCard } from '@/components/dashboard';
import { EMICalculator } from '@/components/financial';
import { PropertyCard } from '@/components/property';
import { Badge, Button, Card, EmptyState, Input, Modal, ProgressBar, Select, StatusBadge, Textarea } from '@/components/ui';
import { BuyerProfileSection } from '@/features/buyer/components/BuyerProfileSection';
import { BuyerPropertySearch } from '@/features/buyer/components/BuyerPropertySearch';
import { MarketplacePage } from '@/pages/public/MarketplacePage';
import { PropertyComparePage } from '@/pages/public/CompareAndSellPages';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

export const BuyerOverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.currentUser);
  const { savedPropertyIds, recentlyViewedIds } = usePreferenceStore();
  const { properties, enquiries, visits, offers } = usePropertyStore();

  const buyerEnquiries = enquiries.slice(0, 6);
  const buyerVisits = visits.slice(0, 6);
  const buyerOffers = offers.slice(0, 6);
  const recommended = properties.filter((p) => p.listingStatus === 'PUBLISHED').slice(0, 3);
  const recentlyViewed = properties.filter((p) => recentlyViewedIds.includes(p.id)).slice(0, 3);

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

      {recentlyViewed.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display text-lg font-bold">Recently Viewed</h3>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recentlyViewed.map((p) => (
              <PropertyCard key={p.id} property={p} compact />
            ))}
          </div>
        </div>
      )}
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

export const BuyerSavedPage: React.FC = () => {
  const { properties } = usePropertyStore();
  const { savedPropertyIds } = usePreferenceStore();
  const [search, setSearch] = useState('');
  const saved = properties.filter(
    (p) =>
      savedPropertyIds.includes(p.id) &&
      `${p.title} ${p.city} ${p.locality}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Saved Properties (${saved.length})`}
        subtitle="Manage your favourite residential and commercial listings."
        actions={
          <Input
            placeholder="Filter saved properties..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
        }
      />
      {saved.length === 0 ? (
        <EmptyState
          title="No saved properties"
          description="Save properties from the marketplace to revisit and compare them anytime."
          action={<Link to="/buyer/discover"><Button variant="secondary">Browse Marketplace</Button></Link>}
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {saved.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      )}
    </div>
  );
};

export const BuyerComparePage: React.FC = () => <PropertyComparePage />;

export const BuyerEnquiriesPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { properties, enquiries, createEnquiry } = usePropertyStore();
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? '');
  const [message, setMessage] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      toast.error('Please enter an enquiry message.');
      return;
    }
    const res = createEnquiry({
      propertyId,
      buyerId: currentUser?.id ?? 'buyer-001',
      buyerName: currentUser?.name ?? 'Demo Buyer',
      buyerEmail: currentUser?.email ?? 'buyer@estatehub.demo',
      message: message.trim(),
    });
    if (res.ok) {
      toast.success(res.message);
      setMessage('');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My Enquiries" subtitle="Create enquiries and track seller or agent responses." />
      <Card>
        <form onSubmit={handleCreate} className="grid gap-3 md:grid-cols-3">
          <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            {properties.slice(0, 15).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
          <Input
            placeholder="Write your enquiry..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            <Send className="h-4 w-4" /> Send Enquiry
          </Button>
        </form>
      </Card>

      <DataTable
        data={enquiries as unknown as Record<string, unknown>[]}
        exportFilename="buyer-enquiries"
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'recipientName', header: 'Host / Seller', sortable: true },
          {
            key: 'message',
            header: 'Conversation',
            render: (row) => (
              <div className="max-w-xs space-y-1 text-xs">
                <p className="font-medium text-slate-800 dark:text-slate-200">{String(row.message)}</p>
                {Boolean(row.response) && (
                  <p className="rounded-lg bg-emerald-50 p-1.5 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                    Reply: {String(row.response)}
                  </p>
                )}
              </div>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (row) => <StatusBadge status={String(row.status)} />,
          },
        ]}
      />
    </div>
  );
};

export const BuyerVisitsPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { properties, visits, scheduleVisit, transitionVisitStatus } = usePropertyStore();
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? '');
  const [date, setDate] = useState('2027-01-22');
  const [slot, setSlot] = useState('11:00 AM');
  const [visitType, setVisitType] = useState<'IN_PERSON' | 'VIRTUAL'>('IN_PERSON');

  return (
    <div className="space-y-6">
      <PageHeader title="Property Visits & Calendar" subtitle="Schedule, reschedule, or cancel property tours." />
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = scheduleVisit({
              propertyId,
              buyerId: currentUser?.id ?? 'buyer-001',
              buyerName: currentUser?.name ?? 'Demo Buyer',
              scheduledDate: date,
              timeSlot: slot,
              visitType,
            });
            if (res.ok) toast.success(res.message);
          }}
          className="grid gap-3 md:grid-cols-5"
        >
          <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className="md:col-span-2">
            {properties.slice(0, 15).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Select value={slot} onChange={(e) => setSlot(e.target.value)}>
            <option value="10:30 AM">10:30 AM</option>
            <option value="11:00 AM">11:00 AM</option>
            <option value="04:00 PM">04:00 PM</option>
          </Select>
          <Select value={visitType} onChange={(e) => setVisitType(e.target.value as 'IN_PERSON' | 'VIRTUAL')}>
            <option value="IN_PERSON">In-Person Visit</option>
            <option value="VIRTUAL">Virtual Tour</option>
          </Select>
          <Button type="submit" variant="secondary">Schedule Visit</Button>
        </form>
      </Card>

      <DataTable
        data={visits as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'scheduledDate', header: 'Date', sortable: true },
          { key: 'timeSlot', header: 'Slot' },
          { key: 'visitType', header: 'Type' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const res = transitionVisitStatus(String(r.id), 'RESCHEDULED', 'Buyer requested new slot');
                    if (res.ok) toast.success(res.message);
                    else toast.error(res.message);
                  }}
                >
                  Reschedule
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    const res = transitionVisitStatus(String(r.id), 'CANCELLED');
                    if (res.ok) toast.success(res.message);
                    else toast.error(res.message);
                  }}
                >
                  Cancel
                </Button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};

export const BuyerOffersPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { properties, offers, submitOffer, updateOfferStatus } = usePropertyStore();
  const buyProps = properties.filter((p) => p.intent !== 'RENT');
  const [modalOpen, setModalOpen] = useState(false);
  const [propId, setPropId] = useState(buyProps[0]?.id ?? '');
  const [amount, setAmount] = useState('7800000');
  const [notes, setNotes] = useState('');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Offers & Negotiations"
        subtitle="Submit simulated purchase offers and track counteroffer timelines."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Handshake className="h-4 w-4" /> Submit Demo Offer
          </Button>
        }
      />

      <DataTable
        data={offers as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'askingPrice', header: 'Asking', render: (r) => formatINR(Number(r.askingPrice)) },
          { key: 'offerAmount', header: 'Your Offer', render: (r) => formatINR(Number(r.offerAmount)) },
          {
            key: 'counterAmount',
            header: 'Counteroffer',
            render: (r) => (r.counterAmount ? formatINR(Number(r.counterAmount)) : '—'),
          },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) =>
              r.status === 'COUNTERED' ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const res = updateOfferStatus(String(r.id), 'ACCEPTED', currentUser?.name ?? 'Buyer');
                    if (res.ok) toast.success(res.message);
                    else toast.error(res.message);
                  }}
                >
                  Accept Counter
                </Button>
              ) : (
                <span className="text-xs text-slate-400">Tracked</span>
              ),
          },
        ]}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Submit Demo Purchase Offer">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = submitOffer({
              propertyId: propId,
              buyerId: currentUser?.id ?? 'buyer-001',
              buyerName: currentUser?.name ?? 'Demo Buyer',
              offerAmount: Number(amount),
              financingType: 'HOME_LOAN',
              notes: notes || 'Standard 30-day closing timeline.',
            });
            if (res.ok) {
              toast.success(res.message);
              setModalOpen(false);
            } else {
              toast.error(res.message);
            }
          }}
          className="space-y-3"
        >
          <Select value={propId} onChange={(e) => setPropId(e.target.value)}>
            {buyProps.slice(0, 15).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({formatINR(p.price)})
              </option>
            ))}
          </Select>
          <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Offer Amount (INR)" />
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Offer terms & conditions..." />
          <Button type="submit" variant="secondary" className="w-full">
            Submit Offer
          </Button>
        </form>
      </Modal>
    </div>
  );
};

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
