import React, { useState } from 'react';
import { Briefcase, Calendar, Handshake, IndianRupee, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { PropertyCard } from '@/components/property';
import { Badge, Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { SUPPORTED_CITIES } from '@/constants';
import { DEMO_BUYERS } from '@/data/users';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { usePropertyStore } from '@/store/propertyStore';
import type { AgentLead } from '@/types';
import { formatINR } from '@/utils';

const STAGES: AgentLead['stage'][] = ['NEW', 'CONTACTED', 'SITE_VISIT', 'NEGOTIATION', 'CLOSED_WON'];

export const AgentOverviewPage: React.FC = () => {
  const { leads, properties, visits, transactions } = usePropertyStore();
  const commissions = transactions.filter((t) => t.type === 'COMMISSION');
  const totalComm = commissions.reduce((a, b) => a + b.amount, 0);
  const closedWon = leads.filter((l) => l.stage === 'CLOSED_WON').length;

  const pipelineData = STAGES.map((st) => ({
    stage: st.replace('_', ' '),
    count: leads.filter((l) => l.stage === st).length,
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="Agent CRM & Deal Pipeline" subtitle="Track leads, site tours, client briefs, and brokerage commissions." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Active Leads" value={leads.length} trend="3 Hot" icon={<Users className="h-5 w-5" />} />
        <StatCard title="Assigned Inventory" value={properties.slice(0, 12).length} icon={<Briefcase className="h-5 w-5" />} accent="gold" />
        <StatCard title="Upcoming Visits" value={visits.filter((v) => v.status === 'CONFIRMED').length} icon={<Calendar className="h-5 w-5" />} accent="navy" />
        <StatCard title="Total Commissions" value={formatINR(totalComm)} subtitle={`${closedWon} closed deals`} icon={<IndianRupee className="h-5 w-5" />} accent="amber" />
      </div>
      <ChartCard
        title="Sales Pipeline Stage Distribution"
        data={pipelineData}
        xKey="stage"
        series={[{ key: 'count', label: 'Leads', color: '#059669' }]}
      />
    </div>
  );
};

export const AgentLeadsKanbanPage: React.FC = () => {
  const { leads, addLead, updateLeadStage } = usePropertyStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('Vijayawada');
  const [budget, setBudget] = useState('9000000');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lead Management CRM & Kanban"
        subtitle="Move leads across pipeline stages or capture new walk-in/website enquiries."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Lead
          </Button>
        }
      />

      <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-5">
        {STAGES.map((stage) => {
          const stageLeads = leads.filter((l) => l.stage === stage);
          return (
            <Card key={stage} className="min-w-[210px] space-y-3 bg-slate-50/70 p-3 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {stage.replace('_', ' ')}
                </span>
                <Badge>{stageLeads.length}</Badge>
              </div>
              <div className="space-y-2">
                {stageLeads.map((lead) => (
                  <div
                    key={lead.id}
                    className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{lead.name}</span>
                      <StatusBadge status={lead.priority} />
                    </div>
                    <p className="text-slate-500">{lead.preferredCity} &bull; {formatINR(lead.budget)}</p>
                    <Select
                      value={lead.stage}
                      onChange={(e) => {
                        updateLeadStage(lead.id, e.target.value as AgentLead['stage']);
                        toast.success(`Moved ${lead.name} to ${e.target.value}`);
                      }}
                      className="h-7 px-2 py-0.5 text-[11px]"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>{s.replace('_', ' ')}</option>
                      ))}
                    </Select>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add New CRM Lead">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            addLead({
              name: name.trim(),
              email: `${name.toLowerCase().replace(/\s+/g, '.')}@estatehub.demo`,
              phone: '+91 98490 55667',
              source: 'WEBSITE',
              priority: 'HOT',
              stage: 'NEW',
              budget: Number(budget) || 8500000,
              preferredCity: city,
              agentId: 'agent-001',
              notes: 'Added via Agent CRM board.',
              nextFollowUp: '2027-01-12',
            });
            toast.success('Lead added to CRM pipeline.');
            setName('');
            setModalOpen(false);
          }}
          className="space-y-3"
        >
          <Input placeholder="Client Full Name *" value={name} onChange={(e) => setName(e.target.value)} />
          <Select value={city} onChange={(e) => setCity(e.target.value)}>
            {SUPPORTED_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
          </Select>
          <Input type="number" placeholder="Target Budget (INR)" value={budget} onChange={(e) => setBudget(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Save Lead</Button>
        </form>
      </Modal>
    </div>
  );
};

export const AgentClientsPage: React.FC = () => {
  const leads = usePropertyStore((s) => s.leads);
  const upcomingFollowUps = leads.filter((l) => l.stage !== 'CLOSED_WON' && l.stage !== 'CLOSED_LOST').slice(0, 4);

  return (
    <div className="space-y-6">
      <PageHeader title="Client Directory & Follow-Up Reminders" subtitle="Active buyer profiles, preferred budgets, and scheduled agent follow-ups." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {upcomingFollowUps.map((f) => (
          <Card key={f.id} className="space-y-1.5 p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold">{f.name}</span>
              <Badge variant="gold">{f.nextFollowUp}</Badge>
            </div>
            <p className="text-slate-500">{f.preferredCity} &bull; {formatINR(f.budget)}</p>
            <Button
              size="sm"
              variant="outline"
              className="mt-1 w-full"
              onClick={() => toast.success(`Follow-up reminder logged for ${f.name}.`)}
            >
              Mark Contacted
            </Button>
          </Card>
        ))}
      </div>
      <DataTable
        data={DEMO_BUYERS as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'name', header: 'Client Name', sortable: true },
          { key: 'city', header: 'Preferred City', sortable: true },
          { key: 'email', header: 'Email' },
          { key: 'phone', header: 'Phone' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const AgentPropertiesPage: React.FC = () => {
  const properties = usePropertyStore((s) => s.properties).slice(0, 9);
  return (
    <div className="space-y-6">
      <PageHeader title="Assigned Property Inventory" subtitle="Verified properties assigned to your agency portfolio." />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {properties.map((p) => <PropertyCard key={p.id} property={p} />)}
      </div>
    </div>
  );
};

export const AgentAppointmentsPage: React.FC = () => {
  const { visits, transitionVisitStatus } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="Appointment Calendar" subtitle="Coordinate buyer property tours and virtual walkthroughs." />
      <DataTable
        data={visits as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'buyerName', header: 'Client' },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'scheduledDate', header: 'Date' },
          { key: 'timeSlot', header: 'Slot' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'act',
            header: 'Action',
            render: (r) => (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const res = transitionVisitStatus(String(r.id), 'CONFIRMED');
                  if (res.ok) toast.success(res.message);
                  else toast.error(res.message);
                }}
              >
                Confirm
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
};

export const AgentDealsCommissionsPage: React.FC = () => {
  const { offers, transactions } = usePropertyStore();
  const commissions = transactions.filter((t) => t.type === 'COMMISSION');
  return (
    <div className="space-y-6">
      <PageHeader title="Deals & Commission Ledger" subtitle="Track active offer negotiations and paid/pending agent commissions." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-slate-500">Active Negotiations</p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-bold"><Handshake className="h-5 w-5 text-[#059669]" /> {offers.length}</p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Paid Commissions (Demo)</p>
          <p className="mt-1 text-2xl font-bold text-[#059669]">
            {formatINR(commissions.filter((c) => c.status === 'COMPLETED').reduce((a, b) => a + b.amount, 0))}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500">Pending Commissions</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">
            {formatINR(commissions.filter((c) => c.status === 'PENDING').reduce((a, b) => a + b.amount, 0))}
          </p>
        </Card>
      </div>
      <DataTable
        data={commissions as unknown as Record<string, unknown>[]}
        exportFilename="agent-commissions"
        columns={[
          { key: 'referenceCode', header: 'Ref' },
          { key: 'propertyTitle', header: 'Deal Property' },
          { key: 'amount', header: 'Commission', render: (r) => formatINR(Number(r.amount)) },
          { key: 'date', header: 'Date' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const AgentAnalyticsPage: React.FC = () => {
  const data = [
    { month: 'Aug', salesLakh: 185, leads: 18 },
    { month: 'Sep', salesLakh: 240, leads: 22 },
    { month: 'Oct', salesLakh: 310, leads: 28 },
    { month: 'Nov', salesLakh: 295, leads: 25 },
    { month: 'Dec', salesLakh: 410, leads: 34 },
  ];
  return (
    <div className="space-y-6">
      <PageHeader title="Agent Performance Analytics" subtitle="Monthly sales volume, client acquisition, and commission velocity." />
      <ChartCard
        title="Monthly Deal Volume (Rs. Lakh)"
        type="line"
        data={data}
        xKey="month"
        series={[{ key: 'salesLakh', label: 'Volume (Lakh)', color: '#D4AF37' }]}
      />
    </div>
  );
};

export const AgentSettingsPage: React.FC = () => <UserProfileSettingsPage />;
