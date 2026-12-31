import React, { useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Home,
  IndianRupee,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable, StatCard } from '@/components/dashboard';
import { Button, Card, Input, Select, StatusBadge, Tabs, Textarea } from '@/components/ui';
import { RentalApplicationForm } from '@/features/tenant/components/RentalApplicationForm';
import { RentalDiscovery } from '@/features/tenant/components/RentalDiscovery';
import { SavedRentals } from '@/features/tenant/components/SavedRentals';
import { TenantAgreements } from '@/features/tenant/components/TenantAgreements';
import { TenantApplications } from '@/features/tenant/components/TenantApplications';
import { TenantProfile } from '@/features/tenant/components/TenantProfile';
import { TenantRentPayments } from '@/features/tenant/components/TenantRentPayments';
import { useSavedRentals } from '@/features/tenant/hooks/useSavedRentals';
import { useAuthStore } from '@/store/authStore';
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
  const { count: savedRentalsCount } = useSavedRentals();

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Tabs
          activeTab={tab}
          onChange={(id) => setTab(id as 'all' | 'saved')}
          tabs={[
            { id: 'all', label: 'All Rentals' },
            { id: 'saved', label: 'Saved Rentals', badge: savedRentalsCount },
          ]}
        />
      </div>
      {tab === 'all' ? (
        <RentalDiscovery />
      ) : (
        <SavedRentals onBrowseRentals={() => setTab('all')} />
      )}
    </div>
  );
};

export const TenantApplicationsPage: React.FC = () => {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="space-y-6">
      <PageHeader title="Rental Applications" subtitle="Apply for rental units, track application progress, or withdraw pending applications." />
      <Card className="space-y-3">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Submit Rental Application
        </h3>
        <RentalApplicationForm onSubmitted={() => setRefreshKey((k) => k + 1)} />
      </Card>

      <TenantApplications refreshKey={refreshKey} />
    </div>
  );
};

export const TenantRentalAgreementPage: React.FC = () => <TenantAgreements />;

export const TenantPaymentsPage: React.FC = () => <TenantRentPayments />;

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

export const TenantSettingsPage: React.FC = () => <TenantProfile />;
