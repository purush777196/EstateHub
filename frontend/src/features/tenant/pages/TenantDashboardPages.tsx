import React, { useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Home,
  IndianRupee,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable, StatCard } from '@/components/dashboard';
import { PropertyCard } from '@/components/property';
import { Badge, Button, Card, EmptyState, Input, Modal, Select, StatusBadge, Tabs, Textarea } from '@/components/ui';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { MarketplacePage } from '@/pages/public/MarketplacePage';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MaintenanceRequest } from '@/types';
import { formatINR } from '@/utils';

export const TenantOverviewPage: React.FC = () => {
  const { rentalAgreements, maintenanceRequests, rentalApplications } = usePropertyStore();
  const activeLease = rentalAgreements[0];
  const openMaintenance = maintenanceRequests.filter((m) => m.status !== 'RESOLVED').length;

  return (
    <div className="space-y-6">
      <PageHeader title="Tenant Living Hub" subtitle="Track your active rental, upcoming rent due, lease documents, and service tickets." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Active Rental" value={activeLease ? '1 Unit' : '0'} subtitle={activeLease?.propertyTitle} icon={<Home className="h-5 w-5" />} />
        <StatCard title="Monthly Rent" value={activeLease ? formatINR(activeLease.monthlyRent, 'RENT') : '—'} icon={<IndianRupee className="h-5 w-5" />} accent="gold" />
        <StatCard title="Pending Maintenance" value={openMaintenance} subtitle="Tickets open/in-progress" icon={<Wrench className="h-5 w-5" />} accent="amber" />
        <StatCard title="Rental Applications" value={rentalApplications.length} subtitle="Across platform" icon={<FileText className="h-5 w-5" />} accent="navy" />
      </div>

      {activeLease && (
        <Card className="grid gap-4 md:grid-cols-3">
          <div>
            <p className="text-xs text-slate-500">Current Residence</p>
            <h3 className="font-bold text-slate-900 dark:text-white">{activeLease.propertyTitle}</h3>
            <p className="text-xs text-slate-500">{activeLease.propertyAddress}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Owner &amp; Lease Term</p>
            <p className="text-sm font-semibold">{activeLease.ownerName}</p>
            <p className="text-xs text-slate-500">{activeLease.startDate} to {activeLease.endDate}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Security Deposit Held</p>
            <p className="text-lg font-bold text-[#059669]">{formatINR(activeLease.securityDeposit)}</p>
            <StatusBadge status={activeLease.status} />
          </div>
        </Card>
      )}
    </div>
  );
};

export const TenantDiscoverPage: React.FC = () => {
  const [tab, setTab] = useState<'all' | 'saved'>('all');
  const properties = usePropertyStore((s) => s.properties);
  const savedIds = usePreferenceStore((s) => s.savedPropertyIds);
  const savedRentals = properties.filter((p) => p.intent === 'RENT' && savedIds.includes(p.id));

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Tabs
          activeTab={tab}
          onChange={(id) => setTab(id as 'all' | 'saved')}
          tabs={[
            { id: 'all', label: 'All Rentals' },
            { id: 'saved', label: 'Saved Rentals', badge: savedRentals.length },
          ]}
        />
      </div>
      {tab === 'all' ? (
        <MarketplacePage
          title="Discover Rental Homes"
          subtitle="Browse furnished, semi-furnished, and ready-to-move rental properties."
          presetIntent="RENT"
        />
      ) : savedRentals.length === 0 ? (
        <EmptyState
          title="No saved rental properties"
          description="Click the heart icon on any rental listing to shortlist homes here."
        />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {savedRentals.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      )}
    </div>
  );
};

export const TenantApplicationsPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { properties, rentalApplications, submitRentalApplication, transitionRentalApplication } =
    usePropertyStore();
  const rentProps = properties.filter((p) => p.intent === 'RENT');
  const [propId, setPropId] = useState(rentProps[0]?.id ?? '');
  const [moveInDate, setMoveInDate] = useState('2027-02-01');
  const [employment, setEmployment] = useState('Software Engineer at TechCorp');

  return (
    <div className="space-y-6">
      <PageHeader title="Rental Applications" subtitle="Apply for rental units or withdraw pending applications." />
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = submitRentalApplication({
              propertyId: propId,
              tenantId: currentUser?.id ?? 'tenant-001',
              tenantName: currentUser?.name ?? 'Demo Tenant',
              moveInDate,
              leaseDurationMonths: 11,
              occupantsCount: 2,
              employmentInfo: employment,
            });
            if (res.ok) toast.success(res.message);
          }}
          className="grid gap-3 md:grid-cols-4"
        >
          <Select value={propId} onChange={(e) => setPropId(e.target.value)} className="md:col-span-2">
            {rentProps.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({formatINR(p.price, 'RENT')})
              </option>
            ))}
          </Select>
          <Input type="date" value={moveInDate} onChange={(e) => setMoveInDate(e.target.value)} />
          <Button type="submit" variant="secondary">Apply for Rental</Button>
          <Input
            value={employment}
            onChange={(e) => setEmployment(e.target.value)}
            placeholder="Employment / Occupation info"
            className="md:col-span-4"
          />
        </form>
      </Card>

      <DataTable
        data={rentalApplications as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'propertyCity', header: 'City' },
          { key: 'monthlyRent', header: 'Rent', render: (r) => formatINR(Number(r.monthlyRent), 'RENT') },
          { key: 'moveInDate', header: 'Move-In' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) =>
              r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW' ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const res = transitionRentalApplication(String(r.id), 'WITHDRAWN');
                    if (res.ok) toast.success(res.message);
                    else toast.error(res.message);
                  }}
                >
                  Withdraw
                </Button>
              ) : (
                <span className="text-xs text-slate-400">—</span>
              ),
          },
        ]}
      />
    </div>
  );
};

export const TenantRentalAgreementPage: React.FC = () => {
  const { rentalAgreements, requestLeaseRenewal } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="My Rental & Agreements" subtitle="Review lease terms, expiry reminders, and submit renewal requests." />
      <div className="grid gap-4 md:grid-cols-2">
        {rentalAgreements.slice(0, 6).map((agr) => (
          <Card key={agr.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold">{agr.propertyTitle}</h3>
                <p className="text-xs text-slate-500">Owner: {agr.ownerName}</p>
              </div>
              <StatusBadge status={agr.status} />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{agr.terms}</p>
            <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
              <span>Term: {agr.startDate} &rarr; {agr.endDate}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={agr.status === 'RENEWAL_REQUESTED'}
                onClick={() => {
                  const res = requestLeaseRenewal(agr.id);
                  if (res.ok) toast.success(res.message);
                }}
              >
                Request Renewal
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export const TenantPaymentsPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { rentalAgreements, transactions, recordSimulatedPayment } = usePropertyStore();
  const [method, setMethod] = useState<'UPI' | 'NETBANKING' | 'CARD'>('UPI');
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<{
    referenceCode: string;
    propertyTitle?: string;
    amount: number;
    paymentMethod: string;
    date: string;
  } | null>(null);
  const activeLease = rentalAgreements[0];
  const rentTxns = transactions.filter((t) => t.type === 'RENT');

  const handlePayRent = () => {
    if (!activeLease) return;
    const res = recordSimulatedPayment({
      type: 'RENT',
      propertyId: activeLease.propertyId,
      propertyTitle: activeLease.propertyTitle,
      payerId: currentUser?.id ?? 'tenant-001',
      payerName: currentUser?.name ?? 'Demo Tenant',
      payeeId: activeLease.ownerId,
      payeeName: activeLease.ownerName,
      amount: activeLease.monthlyRent,
      paymentMethod: method,
      description: `Simulated monthly rent payment for ${activeLease.propertyTitle}`,
    });
    if (res.ok && res.data) {
      toast.success('Simulated rent payment logged! Visible in Owner & Finance dashboards.');
      setSelectedReceipt(res.data);
      setReceiptOpen(true);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Rent Payments (Simulated)" subtitle="Pay monthly rent in demo mode and view receipts." />
      {activeLease && (
        <Card className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <Badge variant="warning">Next Rent Due: 5th Jan 2027</Badge>
            <h3 className="mt-2 font-display text-2xl font-bold text-[#059669]">
              {formatINR(activeLease.monthlyRent, 'RENT')}
            </h3>
            <p className="text-xs text-slate-500">{activeLease.propertyTitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={method} onChange={(e) => setMethod(e.target.value as 'UPI' | 'NETBANKING' | 'CARD')} className="w-40">
              <option value="UPI">Simulated UPI</option>
              <option value="NETBANKING">NetBanking</option>
              <option value="CARD">Debit / Credit Card</option>
            </Select>
            <Button variant="secondary" onClick={handlePayRent}>
              <CreditCard className="h-4 w-4" /> Pay Demo Rent
            </Button>
          </div>
        </Card>
      )}

      <DataTable
        data={rentTxns as unknown as Record<string, unknown>[]}
        exportFilename="tenant-rent-history"
        columns={[
          { key: 'referenceCode', header: 'Ref Code' },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'amount', header: 'Amount', render: (r) => formatINR(Number(r.amount)) },
          { key: 'paymentMethod', header: 'Method' },
          { key: 'date', header: 'Date', sortable: true },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'receipt',
            header: 'Receipt',
            render: (r) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelectedReceipt({
                    referenceCode: String(r.referenceCode),
                    propertyTitle: String(r.propertyTitle),
                    amount: Number(r.amount),
                    paymentMethod: String(r.paymentMethod),
                    date: String(r.date),
                  });
                  setReceiptOpen(true);
                }}
              >
                View Receipt
              </Button>
            ),
          },
        ]}
      />

      <Modal open={receiptOpen} onClose={() => setReceiptOpen(false)} title="Simulated Rent Receipt">
        <div className="space-y-3 text-sm">
          <p className="font-semibold text-[#059669]">Payment Recorded in Demo Ledger</p>
          <p>Reference: <strong>{selectedReceipt?.referenceCode ?? 'EH-SIM'}</strong></p>
          <p>Property: {selectedReceipt?.propertyTitle ?? activeLease?.propertyTitle}</p>
          <p>Amount: {selectedReceipt ? formatINR(selectedReceipt.amount) : activeLease ? formatINR(activeLease.monthlyRent) : '—'}</p>
          <p>Method: {selectedReceipt?.paymentMethod ?? method} &bull; Date: {selectedReceipt?.date ?? 'Today'}</p>
          <p className="text-xs text-slate-500">Note: This is a simulated receipt; no real funds were transferred.</p>
        </div>
      </Modal>
    </div>
  );
};

export const TenantMaintenancePage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { properties, maintenanceRequests, createMaintenanceRequest } = usePropertyStore();
  const rentProps = properties.filter((p) => p.intent === 'RENT');
  const [propId, setPropId] = useState(rentProps[0]?.id ?? '');
  const [category, setCategory] = useState<MaintenanceRequest['category']>('PLUMBING');
  const [priority, setPriority] = useState<MaintenanceRequest['priority']>('MEDIUM');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');

  return (
    <div className="space-y-6">
      <PageHeader title="Maintenance Requests" subtitle="Log repair tickets; Property Owner sees and assigns them live." />
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) {
              toast.error('Please enter a ticket title.');
              return;
            }
            const res = createMaintenanceRequest({
              propertyId: propId,
              tenantId: currentUser?.id ?? 'tenant-001',
              tenantName: currentUser?.name ?? 'Demo Tenant',
              category,
              priority,
              title: title.trim(),
              description: desc.trim() || 'Requested inspection by technician.',
            });
            if (res.ok) {
              toast.success(res.message);
              setTitle('');
              setDesc('');
            }
          }}
          className="grid gap-3 md:grid-cols-4"
        >
          <Select value={propId} onChange={(e) => setPropId(e.target.value)} className="md:col-span-2">
            {rentProps.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </Select>
          <Select value={category} onChange={(e) => setCategory(e.target.value as MaintenanceRequest['category'])}>
            <option value="PLUMBING">Plumbing</option>
            <option value="ELECTRICAL">Electrical</option>
            <option value="HVAC">HVAC / AC</option>
            <option value="APPLIANCE">Appliance</option>
            <option value="GENERAL">General</option>
          </Select>
          <Select value={priority} onChange={(e) => setPriority(e.target.value as MaintenanceRequest['priority'])}>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </Select>
          <Input placeholder="Issue summary *" value={title} onChange={(e) => setTitle(e.target.value)} className="md:col-span-2" />
          <Textarea rows={1} placeholder="Details..." value={desc} onChange={(e) => setDesc(e.target.value)} className="md:col-span-1" />
          <Button type="submit" variant="secondary">Raise Ticket</Button>
        </form>
      </Card>

      <DataTable
        data={maintenanceRequests as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Ticket' },
          { key: 'category', header: 'Category' },
          { key: 'priority', header: 'Priority', render: (r) => <StatusBadge status={String(r.priority)} /> },
          { key: 'assignedVendor', header: 'Assigned Vendor', render: (r) => String(r.assignedVendor || 'Unassigned') },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const TenantMovePage: React.FC = () => {
  const [checklist, setChecklist] = useState([
    { item: 'Electrical switches & MCB inspection', checked: true },
    { item: 'Plumbing & water pressure check', checked: true },
    { item: 'Keys & access card handover (2 sets)', checked: true },
    { item: 'Appliance serial inventory signed', checked: false },
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title="Move-In & Move-Out Checklists" subtitle="Track inspection items and security deposit refund status." />
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="font-bold">Move-In Inspection Checklist</h3>
          {checklist.map((c, idx) => (
            <label
              key={c.item}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
            >
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={c.checked}
                  onChange={() =>
                    setChecklist((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, checked: !row.checked } : row)),
                    )
                  }
                  className="accent-[#059669]"
                />
                {c.item}
              </span>
              <CheckCircle2 className={`h-4 w-4 ${c.checked ? 'text-[#059669]' : 'text-slate-300'}`} />
            </label>
          ))}
        </Card>
        <Card className="space-y-3">
          <h3 className="font-bold">Move-Out &amp; Deposit Refund Tracker</h3>
          <p className="text-xs text-slate-500">Security Deposit Protected: <strong className="text-[#059669]">Rs. 75,000</strong></p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => toast.success('Simulated move-out inspection request sent to owner.')}
          >
            Request Move-Out Inspection
          </Button>
        </Card>
      </div>
    </div>
  );
};

export const TenantSettingsPage: React.FC = () => <UserProfileSettingsPage />;
