import React, { useCallback, useEffect, useState } from 'react';
import { Megaphone, MousePointerClick, Sparkles, Target, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { Badge, Button, Card, Input } from '@/components/ui';
import { BudgetEditModal } from '@/features/marketing/components/BudgetEditModal';
import { CampaignBudgetCard } from '@/features/marketing/components/CampaignBudgetCard';
import { CampaignList } from '@/features/marketing/components/CampaignList';
import { CreateCampaign } from '@/features/marketing/components/CreateCampaign';
import { EditCampaignModal } from '@/features/marketing/components/EditCampaignModal';
import { campaignService } from '@/features/marketing/services/campaign.service';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { usePropertyStore } from '@/store/propertyStore';
import type { MarketingCampaign } from '@/types';
import { formatINR } from '@/utils';

export const MarketingOverviewPage: React.FC = () => {
  const campaigns = usePropertyStore((s) => s.campaigns);
  const active = campaigns.filter((c) => c.status === 'ACTIVE').length;
  const impressions = campaigns.reduce((a, b) => a + b.impressions, 0);
  const clicks = campaigns.reduce((a, b) => a + b.clicks, 0);
  const leads = campaigns.reduce((a, b) => a + b.leadsGenerated, 0);
  const ctr = impressions ? ((clicks / impressions) * 100).toFixed(2) : '0';

  const chartData = campaigns.slice(0, 6).map((c) => ({
    city: c.targetCity.slice(0, 6),
    clicks: c.clicks,
    leads: c.leadsGenerated * 10,
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="Marketing & Growth Center" subtitle="Orchestrate property campaigns, featured placements, and lead acquisition." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Active Campaigns" value={active} subtitle={`of ${campaigns.length} total`} icon={<Megaphone className="h-5 w-5" />} />
        <StatCard title="Total Impressions" value={impressions.toLocaleString('en-IN')} icon={<Sparkles className="h-5 w-5" />} accent="gold" />
        <StatCard title="Clicks & CTR" value={`${clicks.toLocaleString('en-IN')} (${ctr}%)`} icon={<MousePointerClick className="h-5 w-5" />} accent="navy" />
        <StatCard title="Generated Leads" value={leads} trend="High Intent" icon={<TrendingUp className="h-5 w-5" />} accent="amber" />
      </div>
      <ChartCard
        title="Campaign Clicks vs Scaled Leads by Target City"
        data={chartData}
        xKey="city"
        series={[
          { key: 'clicks', label: 'Clicks', color: '#059669' },
          { key: 'leads', label: 'Leads (x10)', color: '#D4AF37' },
        ]}
      />
    </div>
  );
};

export const MarketingCampaignsPage: React.FC = () => {
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCampaign, setEditingCampaign] =
    useState<MarketingCampaign | null>(null);
  const [budgetCampaign, setBudgetCampaign] =
    useState<MarketingCampaign | null>(null);

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    const res = await campaignService.listCampaigns();
    if (res.success && res.data) {
      setCampaigns(res.data.items);
    } else if (res.error) {
      toast.error(res.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCampaigns();
  }, [loadCampaigns]);

  const replaceCampaign = (updated: MarketingCampaign) => {
    setCampaigns((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaign Management"
        subtitle="Create campaign drafts with objectives, target audiences, schedules, and INR budgets."
        actions={
          <CreateCampaign
            onCreated={(created) => {
              setCampaigns((prev) => [created, ...prev]);
            }}
          />
        }
      />
      <CampaignBudgetCard
        campaigns={campaigns}
        onEditBudget={(c) => setBudgetCampaign(c)}
      />
      <CampaignList
        campaigns={campaigns}
        loading={loading}
        onEditCampaign={(c) => setEditingCampaign(c)}
        onManageBudget={(c) => setBudgetCampaign(c)}
        onStatusUpdated={replaceCampaign}
      />
      <EditCampaignModal
        campaign={editingCampaign}
        onClose={() => setEditingCampaign(null)}
        onUpdated={replaceCampaign}
      />
      <BudgetEditModal
        campaign={budgetCampaign}
        onClose={() => setBudgetCampaign(null)}
        onBudgetUpdated={(updated) => replaceCampaign(updated)}
      />
    </div>
  );
};

export const MarketingFeaturedPromosPage: React.FC = () => {
  const { properties, toggleFeaturedProperty } = usePropertyStore();
  const published = properties.filter((p) => p.listingStatus === 'PUBLISHED');
  const [promoCode, setPromoCode] = useState('ESTATE2027');
  const [promoDiscount, setPromoDiscount] = useState('15% Fee Waiver');
  const [promos, setPromos] = useState([
    { code: 'FESTIVE50', discount: '50% Stamp Assistance (Demo)', status: 'ACTIVE' },
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Featured Properties & Promotional Offers"
        subtitle="Promote eligible listings to the Home Page & manage promotional offers."
      />
      <Card className="space-y-3">
        <h3 className="text-sm font-bold">Create Promotional Offer</h3>
        <div className="flex flex-wrap gap-2">
          <Input value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="Promo Code" className="w-40" />
          <Input value={promoDiscount} onChange={(e) => setPromoDiscount(e.target.value)} placeholder="Offer Benefit" className="w-56" />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              if (!promoCode.trim()) return;
              setPromos((prev) => [{ code: promoCode.toUpperCase(), discount: promoDiscount, status: 'ACTIVE' }, ...prev]);
              toast.success(`Promotion ${promoCode.toUpperCase()} activated.`);
            }}
          >
            Add Promotion
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {promos.map((pr) => (
            <Badge key={pr.code} variant="gold">{pr.code}: {pr.discount}</Badge>
          ))}
        </div>
      </Card>
      <DataTable
        data={published as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Property', sortable: true },
          { key: 'city', header: 'City' },
          { key: 'price', header: 'Price', render: (r) => formatINR(Number(r.price)) },
          {
            key: 'isFeatured',
            header: 'Featured Status',
            render: (r) => <Badge variant={r.isFeatured ? 'gold' : 'default'}>{r.isFeatured ? 'Featured' : 'Standard'}</Badge>,
          },
          {
            key: 'toggle',
            header: 'Action',
            render: (r) => (
              <Button
                size="sm"
                variant={r.isFeatured ? 'outline' : 'secondary'}
                onClick={() => {
                  toggleFeaturedProperty(String(r.id), !r.isFeatured);
                  toast.success(!r.isFeatured ? 'Added to Featured Showcase.' : 'Removed from Featured Showcase.');
                }}
              >
                {r.isFeatured ? 'Remove Featured' : 'Make Featured'}
              </Button>
            ),
          },
        ]}
      />
    </div>
  );
};

export const MarketingAdsAudiencePage: React.FC = () => {
  const segments = [
    { name: 'NRI & Luxury Villa Buyers', cities: 'Hyderabad, Bengaluru, Mumbai', budget: 'Rs. 1.5 Cr+', size: '14,200' },
    { name: 'Capital Corridor Plot Investors', cities: 'Vijayawada, Amaravati, Guntur', budget: 'Rs. 30L – 90L', size: '22,800' },
    { name: 'IT Park Rental Seekers', cities: 'Pune, Bengaluru, Hyderabad', budget: 'Rs. 25k – 55k/mo', size: '31,500' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Advertisement Placements & Audience Segments" subtitle="Preview promotional banners and target buyer segments." />
      <Card className="bg-gradient-to-r from-[#0F172A] to-emerald-900 text-white">
        <Badge variant="gold">Banner Preview — Hero Placement</Badge>
        <h3 className="mt-2 font-display text-xl font-bold">Festive Zero-Brokerage Demo Showcase Across 10 Cities</h3>
        <p className="mt-1 text-xs text-slate-300">Active Schedule: Dec 2026 – Feb 2027 &bull; Placement: Public Home &amp; Search Sidebar</p>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        {segments.map((seg) => (
          <Card key={seg.name} className="space-y-2">
            <Target className="h-5 w-5 text-[#059669]" />
            <h3 className="font-bold">{seg.name}</h3>
            <p className="text-xs text-slate-500">{seg.cities}</p>
            <p className="text-xs font-semibold text-[#059669]">{seg.budget} &bull; Est. Reach {seg.size}</p>
          </Card>
        ))}
      </div>
    </div>
  );
};

export const MarketingAnalyticsPage: React.FC = () => {
  const campaigns = usePropertyStore((s) => s.campaigns);
  const channelData = ['SEARCH', 'SOCIAL', 'EMAIL', 'FEATURED_BANNER'].map((ch) => ({
    channel: ch.replace('_', ' '),
    leads: campaigns.filter((c) => c.channel === ch).reduce((a, b) => a + b.leadsGenerated, 0),
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="Marketing Analytics & ROI" subtitle="Compare channel performance, cost per lead, and export reports." />
      <ChartCard
        title="Leads Generated by Channel"
        data={channelData}
        xKey="channel"
        series={[{ key: 'leads', label: 'Leads', color: '#059669' }]}
      />
    </div>
  );
};

export const MarketingSettingsPage: React.FC = () => <UserProfileSettingsPage />;
