import React, { useState } from 'react';
import { Bell, Building2, IndianRupee, Plus, Users, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { RentalYieldCalculator } from '@/components/financial';
import { Badge, Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import { OwnerPortfolio } from './OwnerPortfolio';
import { OwnerProfile } from './OwnerProfile';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

export const OwnerOverviewPage: React.FC = () => {
  const { properties, rentalAgreements, transactions, maintenanceRequests } = usePropertyStore();
  const rentalProps = properties.filter((p) => p.intent === 'RENT');
  const occupiedCount = Math.min(rentalProps.length, rentalAgreements.filter((a) => a.status === 'ACTIVE').length);
  const occupancyRate = rentalProps.length ? Math.round((occupiedCount / rentalProps.length) * 100) : 0;
  const monthlyIncome = rentalAgreements
    .filter((a) => a.status === 'ACTIVE')
    .reduce((acc, a) => acc + a.monthlyRent, 0);
  const openMaintenance = maintenanceRequests.filter((m) => m.status !== 'RESOLVED').length;

  const cashflowChart = [
    { month: 'Aug', income: 280000, expense: 32000 },
    { month: 'Sep', income: 310000, expense: 28000 },
    { month: 'Oct', income: 325000, expense: 41000 },
    { month: 'Nov', income: 340000, expense: 22000 },
    { month: 'Dec', income: monthlyIncome || 365000, expense: 29000 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Property Owner Portfolio" subtitle="Monitor rental occupancy, monthly cashflow, lease renewals, and maintenance." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Rental Properties" value={rentalProps.length} subtitle={`${occupiedCount} occupied`} icon={<Building2 className="h-5 w-5" />} />
        <StatCard title="Occupancy Rate" value={`${occupancyRate}%`} trend="Healthy" icon={<Users className="h-5 w-5" />} accent="gold" />
        <StatCard title="Monthly Rent Roll" value={formatINR(monthlyIncome)} subtitle={`${transactions.filter((t) => t.type === 'RENT').length} payments logged`} icon={<IndianRupee className="h-5 w-5" />} accent="navy" />
        <StatCard title="Open Maintenance" value={openMaintenance} subtitle="Tickets awaiting work" icon={<Wrench className="h-5 w-5" />} accent="amber" />
      </div>

      <ChartCard
        title="Rental Income vs Maintenance Expenses (INR)"
        data={cashflowChart}
        xKey="month"
        series={[
          { key: 'income', label: 'Rental Income', color: '#059669' },
          { key: 'expense', label: 'Expenses', color: '#F59E0B' },
        ]}
      />
    </div>
  );
};

export const OwnerPortfolioPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { properties, createProperty, updateProperty } = usePropertyStore();
  const rentalProps = properties.filter((p) => p.intent === 'RENT');
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('Hyderabad');
  const [rent, setRent] = useState('32000');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rental Property Portfolio"
        subtitle="Add rental units or toggle availability status."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Rental Property
          </Button>
        }
      />
      <DataTable
        data={rentalProps as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Property', sortable: true },
          { key: 'city', header: 'City', sortable: true },
          { key: 'price', header: 'Monthly Rent', render: (r) => formatINR(Number(r.price), 'RENT') },
          { key: 'listingStatus', header: 'Status', render: (r) => <StatusBadge status={String(r.listingStatus)} /> },
          {
            key: 'toggle',
            header: 'Occupancy',
            render: (r) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const next = r.listingStatus === 'RENTED' ? 'PUBLISHED' : 'RENTED';
                  updateProperty(String(r.id), { listingStatus: next });
                  toast.success(`Marked property as ${next}`);
                }}
              >
                {r.listingStatus === 'RENTED' ? 'Mark Vacant' : 'Mark Occupied'}
              </Button>
            ),
          },
        ]}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Rental Unit">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            const c = SUPPORTED_CITIES.find((x) => x.city === city) ?? SUPPORTED_CITIES[0];
            createProperty({
              title: title.trim(),
              description: 'Owner-managed residential rental unit.',
              intent: 'RENT',
              category: 'APARTMENT',
              price: Number(rent) || 25000,
              negotiable: true,
              city,
              locality: 'Central Avenue',
              address: `Central Avenue, ${city}`,
              lat: c.lat,
              lng: c.lng,
              builtUpArea: 1450,
              carpetArea: 1180,
              areaUnit: 'SQ_FT',
              bedrooms: 2,
              bathrooms: 2,
              balconies: 1,
              floorNumber: 4,
              totalFloors: 10,
              parkingSpaces: 1,
              furnishing: 'FURNISHED',
              constructionStatus: 'READY_TO_MOVE',
              propertyAgeYears: 2,
              facing: 'East',
              amenities: ['24x7 Security', 'Power Backup', 'Covered Parking'],
              nearbyAmenities: [],
              images: ['/images/property-fallback.svg'],
              floorPlanUrl: '/images/floorplan-fallback.svg',
              ownerId: currentUser?.id ?? 'owner-001',
              ownerName: currentUser?.name ?? 'Property Owner',
              verificationStatus: 'VERIFIED',
              listingStatus: 'PUBLISHED',
              isFeatured: false,
              isLuxury: false,
              isTrending: false,
            });
            toast.success('Rental property added to portfolio.');
            setTitle('');
            setModalOpen(false);
          }}
          className="space-y-3"
        >
          <Input placeholder="Rental Unit Title *" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Select value={city} onChange={(e) => setCity(e.target.value)}>
            {SUPPORTED_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
          </Select>
          <Input type="number" placeholder="Monthly Rent (INR)" value={rent} onChange={(e) => setRent(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Save Rental Unit</Button>
        </form>
      </Modal>
    </div>
  );
};

export const OwnerTenantsAppsPage: React.FC = () => {
  const { rentalApplications, transitionRentalApplication } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="Tenant Applications & Directory" subtitle="Review incoming tenant applications; Tenant Dashboard updates live." />
      <DataTable
        data={rentalApplications as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'tenantName', header: 'Applicant', sortable: true },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'employmentInfo', header: 'Employment' },
          { key: 'moveInDate', header: 'Move-In' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Review Decision',
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                {r.status === 'SUBMITTED' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const res = transitionRentalApplication(String(r.id), 'UNDER_REVIEW');
                      if (res.ok) toast.success(res.message);
                    }}
                  >
                    Start Review
                  </Button>
                )}
                {r.status === 'UNDER_REVIEW' && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const res = transitionRentalApplication(String(r.id), 'APPROVED');
                        if (res.ok) toast.success(res.message);
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        const res = transitionRentalApplication(String(r.id), 'REJECTED');
                        if (res.ok) toast.success(res.message);
                      }}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};

export const OwnerRentManagementPage: React.FC = () => {
  const transactions = usePropertyStore((s) => s.transactions).filter((t) => t.type === 'RENT');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const filtered = statusFilter === 'ALL' ? transactions : transactions.filter((t) => t.status === statusFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rent Collection & Overdue Reminders"
        subtitle="Track received tenant rent payments, filter pending/overdue items, and send simulated reminders."
        actions={
          <Button variant="outline" size="sm" onClick={() => toast.success('Simulated rent reminders sent to pending tenants.')}>
            <Bell className="h-4 w-4" /> Send All Reminders
          </Button>
        }
      />
      <DataTable
        data={filtered as unknown as Record<string, unknown>[]}
        exportFilename="owner-rent-ledger"
        filters={
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="ALL">All Payments</option>
            <option value="COMPLETED">Completed</option>
            <option value="PENDING">Pending / Overdue</option>
            <option value="FAILED">Failed</option>
          </Select>
        }
        columns={[
          { key: 'referenceCode', header: 'Ref Code' },
          { key: 'payerName', header: 'Tenant', sortable: true },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'amount', header: 'Amount', render: (r) => formatINR(Number(r.amount)) },
          { key: 'date', header: 'Date', sortable: true },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'remind',
            header: 'Reminder',
            render: (r) =>
              r.status !== 'COMPLETED' ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toast.success(`Sent simulated overdue rent reminder to ${String(r.payerName)}.`)}
                >
                  Remind
                </Button>
              ) : (
                <Badge variant="success">Settled</Badge>
              ),
          },
        ]}
      />
    </div>
  );
};

export const OwnerLeasesPage: React.FC = () => {
  const { rentalAgreements, requestLeaseRenewal } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="Lease Management" subtitle="Monitor active leases, upcoming expirations, and renewals." />
      <DataTable
        data={rentalAgreements as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property' },
          { key: 'tenantName', header: 'Tenant' },
          { key: 'monthlyRent', header: 'Rent', render: (r) => formatINR(Number(r.monthlyRent), 'RENT') },
          { key: 'endDate', header: 'Expires' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'renew',
            header: 'Renewal',
            render: (r) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  requestLeaseRenewal(String(r.id));
                  toast.success(`Lease renewal notice issued for ${String(r.tenantName)}.`);
                }}
              >
                Renew Lease
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
};

export const OwnerMaintenancePage: React.FC = () => {
  const { maintenanceRequests, transitionMaintenanceStatus } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="Maintenance Management" subtitle="Assign vendors and advance tenant service tickets." />
      <DataTable
        data={maintenanceRequests as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Issue' },
          { key: 'tenantName', header: 'Tenant' },
          { key: 'priority', header: 'Priority', render: (r) => <StatusBadge status={String(r.priority)} /> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Progress Workflow',
            render: (r) => {
              const id = String(r.id);
              const status = String(r.status);
              return (
                <div className="flex gap-1.5">
                  {status === 'OPEN' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const res = transitionMaintenanceStatus(id, 'ASSIGNED', 'UrbanFix Pro');
                        if (res.ok) toast.success(res.message);
                      }}
                    >
                      Assign Vendor
                    </Button>
                  )}
                  {status === 'ASSIGNED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const res = transitionMaintenanceStatus(id, 'IN_PROGRESS');
                        if (res.ok) toast.success(res.message);
                      }}
                    >
                      Start Work
                    </Button>
                  )}
                  {status === 'IN_PROGRESS' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const res = transitionMaintenanceStatus(id, 'RESOLVED');
                        if (res.ok) toast.success(res.message);
                      }}
                    >
                      Mark Resolved
                    </Button>
                  )}
                  {status === 'RESOLVED' && <Badge variant="success">Completed</Badge>}
                </div>
              );
            },
          },
        ]}
      />
    </div>
  );
};

export const OwnerExpensesAnalyticsPage: React.FC = () => {
  const [expenses, setExpenses] = useState([
    { id: 'exp-1', category: 'Society Maintenance', property: 'Sovereign Sky Residences', amount: 4500, date: '2026-12-15' },
    { id: 'exp-2', category: 'Plumbing Repair', property: 'Emerald Crest Flat', amount: 2200, date: '2026-12-19' },
  ]);
  const [cat, setCat] = useState('Property Tax');
  const [amt, setAmt] = useState('8500');

  return (
    <div className="space-y-6">
      <PageHeader title="Expenses & Rental Yield Analytics" subtitle="Log property expenses and compute net portfolio yield." />
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setExpenses((prev) => [
              { id: `exp-${Date.now()}`, category: cat, property: 'Owner Portfolio', amount: Number(amt) || 0, date: '2026-12-28' },
              ...prev,
            ]);
            toast.success('Expense logged.');
          }}
          className="grid gap-3 sm:grid-cols-3"
        >
          <Input value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Expense category" />
          <Input type="number" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="Amount (INR)" />
          <Button type="submit" variant="secondary">Add Expense</Button>
        </form>
      </Card>
      <DataTable
        data={expenses as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'category', header: 'Category' },
          { key: 'property', header: 'Property' },
          { key: 'amount', header: 'Amount', render: (r) => formatINR(Number(r.amount)) },
          { key: 'date', header: 'Date' },
        ]}
      />
      <RentalYieldCalculator />
    </div>
  );
};

export const OwnerSettingsPage: React.FC = () => <OwnerProfile />;
