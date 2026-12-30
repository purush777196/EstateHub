import React, { useState } from 'react';
import { Building2, Grid3X3, HardHat, IndianRupee, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { ProjectCard } from '@/components/property';
import { Button, Card, Input, Modal, ProgressBar, Select, StatusBadge } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

export const BuilderOverviewPage: React.FC = () => {
  const { projects, projectUnits, enquiries } = usePropertyStore();
  const ongoing = projects.filter((p) => p.status === 'ONGOING').length;
  const available = projectUnits.filter((u) => u.status === 'AVAILABLE').length;
  const booked = projectUnits.filter((u) => u.status === 'BOOKED' || u.status === 'SOLD').length;
  const bookingRevenue = projectUnits
    .filter((u) => u.status === 'BOOKED' || u.status === 'SOLD')
    .reduce((a, b) => a + b.price, 0);

  const progressData = projects.slice(0, 6).map((p) => ({
    name: p.name.split(' ')[0],
    available: p.availableUnits,
    booked: p.totalUnits - p.availableUnits,
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="Builder & Developer Command" subtitle="Manage townships, tower unit inventory, construction milestones, and bookings." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Projects" value={projects.length} subtitle={`${ongoing} ongoing`} icon={<Building2 className="h-5 w-5" />} />
        <StatCard title="Available Units (Matrix)" value={available} subtitle={`${booked} booked/sold`} icon={<Grid3X3 className="h-5 w-5" />} accent="gold" />
        <StatCard title="Booking Revenue" value={formatINR(bookingRevenue)} icon={<IndianRupee className="h-5 w-5" />} accent="navy" />
        <StatCard title="Project Enquiries" value={enquiries.length} icon={<HardHat className="h-5 w-5" />} accent="amber" />
      </div>
      <ChartCard
        title="Unit Inventory Utilization by Project"
        data={progressData}
        xKey="name"
        series={[
          { key: 'booked', label: 'Booked/Sold', color: '#059669' },
          { key: 'available', label: 'Available', color: '#D4AF37' },
        ]}
      />
    </div>
  );
};

export const BuilderProjectsPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { projects, createProject } = usePropertyStore();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('Amaravati');
  const [startingPrice, setStartingPrice] = useState('5800000');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Construction Projects"
        subtitle="Create new residential townships or commercial towers."
        actions={
          <Button variant="secondary" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> New Project
          </Button>
        }
      />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => <ProjectCard key={p.id} project={p} />)}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create Construction Project">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            createProject({
              name: name.trim(),
              builderId: currentUser?.id ?? 'builder-001',
              builderName: currentUser?.name ?? 'Surya Horizon Developers',
              city,
              locality: 'Capital Corridor',
              status: 'ONGOING',
              approvalStatus: 'APPROVED',
              reraNumber: `RERA-${city.slice(0, 3).toUpperCase()}-PRJ-NEW`,
              totalUnits: 64,
              availableUnits: 64,
              startingPrice: Number(startingPrice) || 5500000,
              completionDate: '2028-06-30',
              amenities: ['Clubhouse', 'Swimming Pool', 'EV Charging', '24x7 Security'],
              images: ['/images/property-fallback.svg'],
              description: 'Newly launched RERA-registered demo project.',
              milestones: [
                {
                  id: 'ms-new-1',
                  phase: 'Phase 1',
                  title: 'Site Clearing & Foundation',
                  completionPercent: 20,
                  expectedDate: '2027-03-30',
                  status: 'IN_PROGRESS',
                  notes: 'Initial piling underway.',
                },
              ],
            });
            toast.success('Project created.');
            setName('');
            setOpen(false);
          }}
          className="space-y-3"
        >
          <Input placeholder="Project Name *" value={name} onChange={(e) => setName(e.target.value)} />
          <Select value={city} onChange={(e) => setCity(e.target.value)}>
            {SUPPORTED_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
          </Select>
          <Input type="number" placeholder="Starting Price (INR)" value={startingPrice} onChange={(e) => setStartingPrice(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Launch Project</Button>
        </form>
      </Modal>
    </div>
  );
};

export const BuilderUnitInventoryPage: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const { projects, projectUnits, bookProjectUnit } = usePropertyStore();
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? '');
  const [towerFilter, setTowerFilter] = useState('ALL');
  const [floorFilter, setFloorFilter] = useState('ALL');

  const projectUnitList = projectUnits.filter((u) => u.projectId === selectedProjectId);
  const towers = Array.from(new Set(projectUnitList.map((u) => u.tower)));
  const floors = Array.from(new Set(projectUnitList.map((u) => u.floor))).sort((a, b) => a - b);
  const units = projectUnitList.filter(
    (u) =>
      (towerFilter === 'ALL' || u.tower === towerFilter) &&
      (floorFilter === 'ALL' || String(u.floor) === floorFilter),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tower, Block & Floor Unit Matrix"
        subtitle="Filter apartment inventory by project, tower, and floor; reserve or book units."
        actions={
          <div className="flex flex-wrap gap-2">
            <Select
              value={selectedProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setTowerFilter('ALL');
                setFloorFilter('ALL');
              }}
              className="w-56"
            >
              {projects.slice(0, 6).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            <Select value={towerFilter} onChange={(e) => setTowerFilter(e.target.value)} className="w-32">
              <option value="ALL">All Towers</option>
              {towers.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
            <Select value={floorFilter} onChange={(e) => setFloorFilter(e.target.value)} className="w-32">
              <option value="ALL">All Floors</option>
              {floors.map((f) => <option key={f} value={String(f)}>Floor {f}</option>)}
            </Select>
          </div>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {units.map((u) => (
          <Card key={u.id} className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <span className="font-bold">{u.unitNumber}</span>
              <StatusBadge status={u.status} />
            </div>
            <p className="text-xs text-slate-500">
              {u.tower} &bull; {u.block} &bull; Floor {u.floor} &bull; {u.configuration}
            </p>
            <p className="text-sm font-bold text-[#059669]">{formatINR(u.price)}</p>
            {u.status === 'AVAILABLE' && (
              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                onClick={() => {
                  const res = bookProjectUnit(u.id, currentUser?.id ?? 'buyer-001', currentUser?.name ?? 'Demo Buyer');
                  if (res.ok) toast.success(res.message);
                  else toast.error(res.message);
                }}
              >
                Demo Book Unit
              </Button>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
};

export const BuilderConstructionPage: React.FC = () => {
  const projects = usePropertyStore((s) => s.projects);
  return (
    <div className="space-y-6">
      <PageHeader title="Construction Milestones & Timeline" subtitle="Track structural phases and expected handover dates." />
      <div className="grid gap-4 md:grid-cols-2">
        {projects.slice(0, 6).map((p) => (
          <Card key={p.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{p.name}</h3>
              <StatusBadge status={p.status} />
            </div>
            {p.milestones.map((ms) => (
              <div key={ms.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span>{ms.phase}: {ms.title}</span>
                  <span>{ms.expectedDate}</span>
                </div>
                <ProgressBar value={ms.completionPercent} />
              </div>
            ))}
          </Card>
        ))}
      </div>
    </div>
  );
};

export const BuilderBookingsPage: React.FC = () => {
  const { projectUnits, enquiries } = usePropertyStore();
  const booked = projectUnits.filter((u) => u.status === 'BOOKED' || u.status === 'RESERVED');
  return (
    <div className="space-y-6">
      <PageHeader title="Bookings & Customer Enquiries" subtitle="Monitor unit reservations and buyer project enquiries." />
      <DataTable
        data={booked as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'unitNumber', header: 'Unit' },
          { key: 'tower', header: 'Tower' },
          { key: 'configuration', header: 'Config' },
          { key: 'price', header: 'Price', render: (r) => formatINR(Number(r.price)) },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
      <DataTable
        data={enquiries.slice(0, 12) as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'buyerName', header: 'Customer' },
          { key: 'propertyTitle', header: 'Project / Asset' },
          { key: 'message', header: 'Requirement' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const BuilderAnalyticsPage: React.FC = () => {
  const projects = usePropertyStore((s) => s.projects);
  const data = projects.slice(0, 6).map((p) => ({
    name: p.name.split(' ')[0],
    revenueCr: Math.round(((p.totalUnits - p.availableUnits) * p.startingPrice) / 10000000),
  }));
  return (
    <div className="space-y-6">
      <PageHeader title="Builder Financial Overview & Reports" subtitle="Revenue projections and inventory absorption across projects." />
      <ChartCard
        title="Estimated Project Revenue (Rs. Crore)"
        data={data}
        xKey="name"
        series={[{ key: 'revenueCr', label: 'Revenue (Cr)', color: '#059669' }]}
      />
    </div>
  );
};

export const BuilderSettingsPage: React.FC = () => <UserProfileSettingsPage />;
