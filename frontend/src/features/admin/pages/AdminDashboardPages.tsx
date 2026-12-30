import React, { useState } from 'react';
import {
  Activity,
  Briefcase,
  Building2,
  CheckCircle2,
  IndianRupee,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { Badge, Button, Card, Input, Select, StatusBadge } from '@/components/ui';
import { ROLE_META, SUPPORTED_CITIES } from '@/constants';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { healthService } from '@/services';
import { ENV_CONFIG } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { UserRole } from '@/types';
import { formatINR } from '@/utils';

export const AdminOverviewPage: React.FC = () => {
  const users = useAuthStore((s) => s.users);
  const { properties, transactions, verifications } = usePropertyStore();
  const pendingApprovals = properties.filter((p) => p.listingStatus === 'PENDING_APPROVAL' || p.listingStatus === 'APPROVED').length;
  const totalRevenue = transactions
    .filter((t) => t.status === 'COMPLETED' && t.type !== 'EXPENSE')
    .reduce((a, b) => a + b.amount, 0);

  const growthData = [
    { month: 'Aug', users: 68, listings: 22 },
    { month: 'Sep', users: 82, listings: 30 },
    { month: 'Oct', users: 94, listings: 38 },
    { month: 'Nov', users: 103, listings: 45 },
    { month: 'Dec', users: users.length, listings: properties.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Super Admin Governance (Simulated)"
        subtitle="Platform-wide oversight across 12 roles, listings, moderation, complaints, and audit trails."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Registered Demo Users" value={users.length} subtitle="Across 12 roles" icon={<Users className="h-5 w-5" />} />
        <StatCard title="Property Listings" value={properties.length} subtitle={`${pendingApprovals} pending moderation`} icon={<Building2 className="h-5 w-5" />} accent="gold" />
        <StatCard title="Verification Queue" value={verifications.filter((v) => v.status === 'PENDING').length} icon={<ShieldAlert className="h-5 w-5" />} accent="amber" />
        <StatCard title="Platform Demo Volume" value={formatINR(totalRevenue)} icon={<IndianRupee className="h-5 w-5" />} accent="navy" />
      </div>
      <ChartCard
        title="Platform Users & Listings Growth"
        type="line"
        data={growthData}
        xKey="month"
        series={[
          { key: 'users', label: 'Demo Users', color: '#059669' },
          { key: 'listings', label: 'Properties', color: '#D4AF37' },
        ]}
      />
    </div>
  );
};

export const AdminUsersRolesPage: React.FC = () => {
  const { users, toggleUserStatus } = useAuthStore();
  const [roleFilter, setRoleFilter] = useState('ALL');
  const filtered = roleFilter === 'ALL' ? users : users.filter((u) => u.role === roleFilter);

  return (
    <div className="space-y-6">
      <PageHeader title="User Management & 12-Role Permission Matrix" subtitle="Activate/suspend demo accounts and review module ownership." />
      <DataTable
        data={filtered as unknown as Record<string, unknown>[]}
        exportFilename="platform-users"
        filters={
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-48">
            <option value="ALL">All 12 Roles</option>
            {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
              <option key={r} value={r}>{ROLE_META[r].label}</option>
            ))}
          </Select>
        }
        columns={[
          { key: 'name', header: 'Name', sortable: true },
          { key: 'role', header: 'Role' },
          { key: 'city', header: 'City' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'act',
            header: 'Action',
            render: (r) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  toggleUserStatus(String(r.id));
                  toast.success('Demo user account status updated.');
                }}
              >
                {r.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
              </Button>
            ),
          },
        ]}
      />

      <Card className="space-y-3">
        <h3 className="font-bold">12-Role Module Matrix</h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(ROLE_META) as UserRole[]).map((role) => (
            <div key={role} className="rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
              <p className="font-bold">{ROLE_META[role].label}</p>
              <p className="text-slate-500">{ROLE_META[role].route} &bull; {ROLE_META[role].teamMember}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export const AdminPropertyModerationPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { properties, transitionListingStatus, toggleFeaturedProperty } = usePropertyStore();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Property Moderation & Listing Approvals"
        subtitle="Approve pending listings and publish eligible properties directly to the Public Marketplace."
      />
      <DataTable
        data={properties as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Property', sortable: true },
          { key: 'city', header: 'City' },
          { key: 'listingStatus', header: 'Status', render: (r) => <StatusBadge status={String(r.listingStatus)} /> },
          { key: 'verificationStatus', header: 'Verification', render: (r) => <StatusBadge status={String(r.verificationStatus)} /> },
          {
            key: 'act',
            header: 'Moderation',
            render: (r) => {
              const id = String(r.id);
              const status = String(r.listingStatus);
              return (
                <div className="flex flex-wrap gap-1.5">
                  {status === 'PENDING_APPROVAL' && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const res = transitionListingStatus(id, 'APPROVED', currentUser?.name ?? 'Admin', 'SUPER_ADMIN');
                          if (res.ok) toast.success(res.message);
                        }}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          const res = transitionListingStatus(id, 'REJECTED', currentUser?.name ?? 'Admin', 'SUPER_ADMIN', 'Incomplete details');
                          if (res.ok) toast.success(res.message);
                        }}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                  {status === 'APPROVED' && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        const res = transitionListingStatus(id, 'PUBLISHED', currentUser?.name ?? 'Admin', 'SUPER_ADMIN');
                        if (res.ok) toast.success(res.message);
                      }}
                    >
                      Publish Live
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      toggleFeaturedProperty(id, !r.isFeatured);
                      toast.success('Featured state updated.');
                    }}
                  >
                    {r.isFeatured ? 'Unfeature' : 'Feature'}
                  </Button>
                </div>
              );
            },
          },
        ]}
      />
    </div>
  );
};

export const AdminPartnersPage: React.FC = () => {
  const { users, toggleUserStatus } = useAuthStore();
  const partners = users.filter((u) => u.role === 'AGENT' || u.role === 'BUILDER');
  return (
    <div className="space-y-6">
      <PageHeader title="Agent & Builder Partner Management" subtitle="Approve or suspend agent and developer accounts." />
      <DataTable
        data={partners as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'name', header: 'Partner', sortable: true },
          { key: 'role', header: 'Type' },
          { key: 'city', header: 'City' },
          { key: 'reraId', header: 'RERA ID' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'act',
            header: 'Control',
            render: (r) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  toggleUserStatus(String(r.id));
                  toast.success('Partner status updated.');
                }}
              >
                <Briefcase className="h-3.5 w-3.5" /> Toggle Status
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
};

export const AdminComplaintsPage: React.FC = () => {
  const { complaints, resolveComplaint } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="Complaint & Escalation Management" subtitle="Track and resolve customer and partner support tickets." />
      <DataTable
        data={complaints as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'userName', header: 'Reporter' },
          { key: 'category', header: 'Category' },
          { key: 'subject', header: 'Subject' },
          { key: 'priority', header: 'Priority', render: (r) => <StatusBadge status={String(r.priority)} /> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'act',
            header: 'Action',
            render: (r) =>
              r.status !== 'RESOLVED' ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    resolveComplaint(String(r.id), 'RESOLVED', 'Resolved by Admin Desk (simulated).');
                    toast.success('Complaint marked resolved.');
                  }}
                >
                  Resolve
                </Button>
              ) : (
                <Badge variant="success">Closed</Badge>
              ),
          },
        ]}
      />
    </div>
  );
};

export const AdminConfigCmsPage: React.FC = () => {
  const [commissionRate, setCommissionRate] = useState('2.0');
  const [aiEnabled, setAiEnabled] = useState(true);
  const [demoNotice, setDemoNotice] = useState('Welcome to EstateHub 2027 Demo Showcase');

  return (
    <div className="space-y-6">
      <PageHeader title="CMS & Platform Configuration" subtitle="Configure cities, commission defaults, banners, and feature flags." />
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="font-bold">Platform Settings</h3>
          <label className="block text-xs font-semibold">
            Standard Brokerage Fee (%)
            <Input value={commissionRate} onChange={(e) => setCommissionRate(e.target.value)} className="mt-1" />
          </label>
          <label className="block text-xs font-semibold">
            Homepage Announcement Banner
            <Input value={demoNotice} onChange={(e) => setDemoNotice(e.target.value)} className="mt-1" />
          </label>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} className="accent-[#059669]" />
            Enable AI Property Valuation Estimator Interface
          </label>
          <Button variant="secondary" size="sm" onClick={() => toast.success('Platform configuration saved (demo).')}>
            Save Configuration
          </Button>
        </Card>

        <Card className="space-y-3">
          <h3 className="font-bold">Supported Cities ({SUPPORTED_CITIES.length})</h3>
          <div className="flex flex-wrap gap-2">
            {SUPPORTED_CITIES.map((c) => (
              <Badge key={c.city} variant="info">{c.city}</Badge>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

export const AdminAuditSystemPage: React.FC = () => {
  const auditLogs = usePropertyStore((s) => s.auditLogs);
  const [backendStatus, setBackendStatus] = useState<string>(
    ENV_CONFIG.useMockApi ? 'MOCK MODE (Click Probe)' : 'CHECKING...',
  );
  const [dbStatus, setDbStatus] = useState<string>('PLANNED / CHECK');

  const handleProbeBackend = async () => {
    setBackendStatus('PROBING...');
    setDbStatus('PROBING...');
    const [healthRes, readyRes] = await Promise.all([
      healthService.checkHealth(),
      healthService.checkReadiness(),
    ]);
    setBackendStatus(
      healthRes.success && healthRes.data ? `ONLINE (${healthRes.data.status})` : 'UNREACHABLE',
    );
    setDbStatus(
      readyRes.success && readyRes.data
        ? `CONNECTED (${readyRes.data.database})`
        : readyRes.statusCode === 503
        ? 'DISCONNECTED (503)'
        : 'UNREACHABLE',
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs & System Monitoring"
        subtitle="Track administrative actions and live Node.js/Express + PostgreSQL health."
        actions={
          <Button size="sm" variant="outline" onClick={handleProbeBackend}>
            <Activity className="h-4 w-4" /> Check Backend Health
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { name: 'React Frontend SPA', status: 'ONLINE (Local)' },
          { name: 'Express.js API (5000)', status: backendStatus },
          { name: 'PostgreSQL + Prisma', status: dbStatus },
          { name: 'FastAPI AI Service', status: 'TYPED ADAPTER READY' },
        ].map((svc) => (
          <Card key={svc.name} className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Activity className="h-3.5 w-3.5 text-[#059669]" /> {svc.name}
            </p>
            <p className="flex items-center gap-1.5 text-sm font-bold">
              <CheckCircle2 className="h-4 w-4 text-[#16A34A]" /> {svc.status}
            </p>
          </Card>
        ))}
      </div>
      <DataTable
        data={auditLogs as unknown as Record<string, unknown>[]}
        exportFilename="estatehub-audit-logs"
        columns={[
          { key: 'timestamp', header: 'Timestamp', sortable: true },
          { key: 'actorName', header: 'Actor' },
          { key: 'actorRole', header: 'Role' },
          { key: 'action', header: 'Action' },
          { key: 'details', header: 'Details' },
        ]}
      />
    </div>
  );
};

export const AdminSettingsPage: React.FC = () => <UserProfileSettingsPage />;
