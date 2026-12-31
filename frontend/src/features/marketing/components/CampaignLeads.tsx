import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Mail,
  Plus,
  RotateCcw,
  Search,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { LeadSourceChart } from '@/features/marketing/components/LeadSourceChart';
import { LeadStatusBadge } from '@/features/marketing/components/LeadStatusBadge';
import {
  createMarketingLeadSchema,
  LEAD_SOURCE_OPTIONS,
  marketingLeadService,
  VALID_LEAD_TRANSITIONS,
  type MarketingLeadRecord,
  type MarketingLeadSource,
  type MarketingLeadStatus,
  type MarketingLeadSummary,
} from '@/features/marketing/services/marketingLead.service';
import { usePropertyStore } from '@/store/propertyStore';

const EMPTY_SUMMARY: MarketingLeadSummary = {
  totalLeads: 0,
  byStatus: { NEW: 0, CONTACTED: 0, CONVERTED: 0, CLOSED: 0 },
  conversionRatePercent: 0,
  byCampaign: [],
  bySource: LEAD_SOURCE_OPTIONS.map((opt) => ({
    source: opt.value,
    label: opt.label,
    leadCount: 0,
    convertedCount: 0,
  })),
};

export const CampaignLeads: React.FC = () => {
  const { campaigns } = usePropertyStore();
  const [leads, setLeads] = useState<MarketingLeadRecord[]>([]);
  const [summary, setSummary] = useState<MarketingLeadSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [campaignFilter, setCampaignFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | MarketingLeadSource>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MarketingLeadStatus>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [campaignId, setCampaignId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [source, setSource] = useState<MarketingLeadSource>('SEARCH_ADS');
  const [propertyInterest, setPropertyInterest] = useState('');
  const [consentGranted, setConsentGranted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    const res = await marketingLeadService.listLeads({
      campaignId: campaignFilter !== 'ALL' ? campaignFilter : undefined,
      source: sourceFilter !== 'ALL' ? sourceFilter : undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
      search: searchQuery.trim() || undefined,
    });

    if (res.success && res.data) {
      setLeads(res.data.items);
      setSummary(res.data.summary);
    } else if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Unable to load campaign leads');
    }
    setLoading(false);
  }, [campaignFilter, sourceFilter, statusFilter, searchQuery]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const openCreateModal = () => {
    setCampaignId(campaigns[0]?.id ?? '');
    setCustomerName('');
    setCustomerEmail('');
    setSource('SEARCH_ADS');
    setPropertyInterest('');
    setConsentGranted(false);
    setFormError(null);
    setCreateOpen(true);
  };

  const handleStatusChange = async (
    lead: MarketingLeadRecord,
    nextStatus: MarketingLeadStatus,
  ) => {
    setUpdatingId(lead.id);
    const res = await marketingLeadService.updateLeadStatus(lead.id, nextStatus);
    setUpdatingId(null);

    if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Failed to update lead status');
      return;
    }

    toast.success(`Updated ${lead.customerName} to ${nextStatus}.`);
    void loadLeads();
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = createMarketingLeadSchema.safeParse({
      campaignId,
      customerName,
      customerEmail,
      source,
      consentGranted,
      propertyInterest: propertyInterest.trim() || undefined,
    });

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Invalid lead details';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setSaving(true);
    const res = await marketingLeadService.createLead(parsed.data);
    setSaving(false);

    if (!res.success || !res.data) {
      const msg = res.error ?? res.message ?? 'Unable to record campaign lead';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    toast.success(`Recorded consented lead for ${res.data.customerName}.`);
    setCreateOpen(false);
    void loadLeads();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Campaign Leads</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {summary.totalLeads}
            </p>
          </div>
          <Users className="h-5 w-5 text-[#059669]" />
        </Card>
        <Card className="flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Converted Leads</p>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {summary.byStatus.CONVERTED}
            </p>
          </div>
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
        </Card>
        <Card className="flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Lead Conversion Rate</p>
            <p
              className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white"
              data-testid="lead-conversion-rate"
            >
              {summary.conversionRatePercent}%
            </p>
          </div>
          <TrendingUp className="h-5 w-5 text-amber-500" />
        </Card>
        <Card className="flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Contacted Pipeline</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              {summary.byStatus.CONTACTED}
            </p>
          </div>
          <UserCheck className="h-5 w-5 text-sky-600" />
        </Card>
      </div>

      <LeadSourceChart summary={summary} />

      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Campaign-Generated Leads
            </h3>
            <p className="text-xs text-slate-500">
              Track consented leads by campaign, acquisition source, generation date, and conversion stage.
            </p>
          </div>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Record Consented Lead
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search campaign leads"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search leads by name, email, campaign, or interest..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter leads by campaign"
            value={campaignFilter}
            onChange={(e) => setCampaignFilter(e.target.value)}
            className="w-48"
          >
            <option value="ALL">All Campaigns</option>
            {campaigns.map((camp) => (
              <option key={camp.id} value={camp.id}>
                {camp.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter leads by source"
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as 'ALL' | MarketingLeadSource)
            }
            className="w-44"
          >
            <option value="ALL">All Sources</option>
            {LEAD_SOURCE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter leads by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | MarketingLeadStatus)
            }
            className="w-40"
          >
            <option value="ALL">All Statuses</option>
            <option value="NEW">New</option>
            <option value="CONTACTED">Contacted</option>
            <option value="CONVERTED">Converted</option>
            <option value="CLOSED">Closed</option>
          </Select>

          {(searchQuery ||
            campaignFilter !== 'ALL' ||
            sourceFilter !== 'ALL' ||
            statusFilter !== 'ALL') && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchQuery('');
                setCampaignFilter('ALL');
                setSourceFilter('ALL');
                setStatusFilter('ALL');
              }}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      </Card>

      {loading ? (
        <Card className="p-6 text-center text-sm text-slate-500">
          Loading campaign leads...
        </Card>
      ) : leads.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-8 text-center">
          <Users className="h-8 w-8 text-emerald-600" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No campaign leads match the current filters
          </p>
          <p className="text-xs text-slate-500">
            Record a consented lead or reset your campaign, source, and status filters.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {leads.map((lead) => {
            const allowedTransitions = VALID_LEAD_TRANSITIONS[lead.status];
            return (
              <Card
                key={lead.id}
                className="flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center"
                data-testid={`campaign-lead-row-${lead.id}`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {lead.customerName}
                    </h4>
                    <LeadStatusBadge status={lead.status} />
                    <Badge variant="gold">{lead.sourceLabel}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" />
                      {lead.customerEmail}
                    </span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Campaign: {lead.campaignName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Generated {lead.generatedDate}
                    </span>
                  </div>

                  {lead.propertyInterest && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Interest: {lead.propertyInterest}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {allowedTransitions.map((nextStatus) => (
                    <Button
                      key={nextStatus}
                      size="sm"
                      variant={nextStatus === 'CONVERTED' ? 'primary' : 'outline'}
                      disabled={updatingId === lead.id}
                      onClick={() => void handleStatusChange(lead, nextStatus)}
                    >
                      Mark {nextStatus.charAt(0) + nextStatus.slice(1).toLowerCase()}
                    </Button>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => {
          if (!saving) setCreateOpen(false);
        }}
        title="Record Consented Campaign Lead"
      >
        <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-3" noValidate>
          <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Campaign *</span>
            <Select
              aria-label="Lead Campaign"
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
            >
              {campaigns.map((camp) => (
                <option key={camp.id} value={camp.id}>
                  {camp.name}
                </option>
              ))}
            </Select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Customer Name *</span>
              <Input
                aria-label="Lead Customer Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g., Priya Verma"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Consented Email *</span>
              <Input
                aria-label="Lead Customer Email"
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="priya@example.com"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Lead Source *</span>
              <Select
                aria-label="Lead Source"
                value={source}
                onChange={(e) => setSource(e.target.value as MarketingLeadSource)}
              >
                {LEAD_SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Property Interest</span>
              <Input
                aria-label="Lead Property Interest"
                value={propertyInterest}
                onChange={(e) => setPropertyInterest(e.target.value)}
                placeholder="e.g., 3BHK Apartment in Whitefield"
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={consentGranted}
              onChange={(e) => setConsentGranted(e.target.checked)}
              aria-label="Customer consent confirmation"
            />
            <span>Customer explicitly consented to marketing follow-up for this campaign.</span>
          </label>

          {formError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Recording...' : 'Save Lead'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
