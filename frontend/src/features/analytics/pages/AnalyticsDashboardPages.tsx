import React, { useState } from 'react';
import { BarChart3, MapPin, Sparkles, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { RentalYieldCalculator } from '@/components/financial';
import { PropertyMap } from '@/components/property/PropertyMap';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import { CATEGORY_LABELS, SUPPORTED_CITIES } from '@/constants';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { analyticsService, type ValuationResult } from '@/services';
import { ENV_CONFIG } from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';
import type { PropertyCategory } from '@/types';
import { formatINR } from '@/utils';

export const AnalyticsOverviewPage: React.FC = () => {
  const properties = usePropertyStore((s) => s.properties);
  const buyProps = properties.filter((p) => p.intent !== 'RENT');
  const avgPrice = buyProps.length
    ? Math.round(buyProps.reduce((a, b) => a + b.price, 0) / buyProps.length)
    : 0;

  const cityAvgData = SUPPORTED_CITIES.slice(0, 7).map((c) => {
    const cityProps = buyProps.filter((p) => p.city === c.city);
    const avgLakh = cityProps.length
      ? Math.round(cityProps.reduce((a, b) => a + b.price, 0) / cityProps.length / 100000)
      : 65;
    return { city: c.city.slice(0, 6), avgLakh, count: cityProps.length * 10 };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Real Estate Analytics & AI Intelligence"
        subtitle="Deterministic pricing benchmarks, valuation interfaces, and simulated demand forecasts."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Properties Analyzed" value={properties.length} icon={<BarChart3 className="h-5 w-5" />} />
        <StatCard title="Average Sale Price" value={formatINR(avgPrice)} icon={<TrendingUp className="h-5 w-5" />} accent="gold" />
        <StatCard title="Market Demand Index" value="84 / 100" subtitle="Simulated index" icon={<Sparkles className="h-5 w-5" />} accent="navy" />
        <StatCard title="Avg Gross Rental Yield" value="4.2%" subtitle="Residential benchmark" icon={<MapPin className="h-5 w-5" />} accent="amber" />
      </div>
      <ChartCard
        title="City-Wise Average Sale Price (Rs. Lakh)"
        data={cityAvgData}
        xKey="city"
        series={[{ key: 'avgLakh', label: 'Avg Price (Lakh)', color: '#059669' }]}
      />
    </div>
  );
};

export const AnalyticsPricesPage: React.FC = () => {
  const properties = usePropertyStore((s) => s.properties);
  const rows = SUPPORTED_CITIES.map((c) => {
    const list = properties.filter((p) => p.city === c.city && p.intent !== 'RENT');
    const avg = list.length ? Math.round(list.reduce((a, b) => a + b.price, 0) / list.length) : 0;
    return { id: c.city, city: c.city, state: c.state, listings: list.length, avgPrice: avg };
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Property Price Analytics" subtitle="Compare city-wise averages, category rates, and export market CSVs." />
      <DataTable
        data={rows as unknown as Record<string, unknown>[]}
        exportFilename="city-price-analytics"
        columns={[
          { key: 'city', header: 'City', sortable: true },
          { key: 'state', header: 'State' },
          { key: 'listings', header: 'Analyzed Sale Assets', sortable: true },
          { key: 'avgPrice', header: 'Avg Price', render: (r) => formatINR(Number(r.avgPrice)) },
        ]}
      />
    </div>
  );
};

export const AnalyticsValuationPage: React.FC = () => {
  const [city, setCity] = useState('Vijayawada');
  const [category, setCategory] = useState<PropertyCategory>('APARTMENT');
  const [areaSqFt, setAreaSqFt] = useState(1650);
  const [bedrooms, setBedrooms] = useState(3);
  const [bathrooms, setBathrooms] = useState(2);
  const [age, setAge] = useState(2);
  const [furnishing, setFurnishing] = useState<'UNFURNISHED' | 'SEMI_FURNISHED' | 'FURNISHED'>('SEMI_FURNISHED');
  const [amenitiesCount, setAmenitiesCount] = useState(5);
  const [result, setResult] = useState<ValuationResult | null>(null);

  const runEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await analyticsService.estimatePropertyValuation({
      city,
      category,
      areaSqFt,
      bedrooms,
      bathrooms,
      propertyAgeYears: age,
      furnishing,
      amenitiesCount,
    });
    if (res.success && res.data) {
      setResult(res.data);
      toast.success('Deterministic demo valuation computed.');
    } else {
      toast.error(res.error || 'AI service endpoint unavailable.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Property Valuation Interface (Demo Estimator)"
        subtitle="Typed FastAPI integration interface. Uses deterministic client-side estimation while VITE_USE_MOCK_API=true."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <form onSubmit={runEstimate} className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              City
              <Select value={city} onChange={(e) => setCity(e.target.value)} className="mt-1">
                {SUPPORTED_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
              </Select>
            </label>
            <label className="text-xs font-semibold">
              Property Type
              <Select value={category} onChange={(e) => setCategory(e.target.value as PropertyCategory)} className="mt-1">
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </label>
            <label className="text-xs font-semibold">
              Area (sq.ft.)
              <Input type="number" value={areaSqFt} onChange={(e) => setAreaSqFt(Number(e.target.value) || 500)} className="mt-1" />
            </label>
            <label className="text-xs font-semibold">
              Bedrooms / Bathrooms
              <div className="mt-1 grid grid-cols-2 gap-2">
                <Input type="number" value={bedrooms} onChange={(e) => setBedrooms(Number(e.target.value) || 0)} />
                <Input type="number" value={bathrooms} onChange={(e) => setBathrooms(Number(e.target.value) || 1)} />
              </div>
            </label>
            <label className="text-xs font-semibold">
              Property Age (Years)
              <Input type="number" value={age} onChange={(e) => setAge(Number(e.target.value) || 0)} className="mt-1" />
            </label>
            <label className="text-xs font-semibold">
              Furnishing
              <Select value={furnishing} onChange={(e) => setFurnishing(e.target.value as typeof furnishing)} className="mt-1">
                <option value="UNFURNISHED">Unfurnished</option>
                <option value="SEMI_FURNISHED">Semi-Furnished</option>
                <option value="FURNISHED">Furnished</option>
              </Select>
            </label>
            <label className="text-xs font-semibold sm:col-span-2">
              Amenities Count ({amenitiesCount})
              <input
                type="range"
                min={0}
                max={12}
                value={amenitiesCount}
                onChange={(e) => setAmenitiesCount(Number(e.target.value))}
                className="mt-2 w-full accent-[#059669]"
              />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" variant="secondary" className="w-full">
                <Sparkles className="h-4 w-4" /> Calculate Demo Valuation
              </Button>
            </div>
          </form>
        </Card>

        <Card className="space-y-4">
          <Badge variant="gold">Demo Estimation Output</Badge>
          {result ? (
            <>
              <div>
                <p className="text-xs text-slate-500">Estimated Fair Market Value (Demo)</p>
                <p className="font-display text-3xl font-extrabold text-[#059669]">
                  {formatINR(result.estimatedPrice)}
                </p>
                <p className="text-xs text-slate-500">
                  Range: {formatINR(result.minEstimate)} – {formatINR(result.maxEstimate)} &bull; Rs.{' '}
                  {result.pricePerSqFt.toLocaleString('en-IN')}/sq.ft.
                </p>
              </div>
              <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                <p className="font-bold">Calculation Breakdown:</p>
                {result.explanation.map((line) => (
                  <p key={line} className="text-slate-600 dark:text-slate-300">&bull; {line}</p>
                ))}
              </div>
              <p className="text-[11px] text-amber-700 dark:text-amber-300">{result.disclaimer}</p>
            </>
          ) : (
            <p className="text-sm text-slate-500">
              Adjust property attributes on the left and click Calculate Demo Valuation to inspect deterministic pricing factors.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
};

export const AnalyticsGeoPage: React.FC = () => {
  const properties = usePropertyStore((s) => s.properties).filter((p) => p.listingStatus === 'PUBLISHED');
  const [prefCity, setPrefCity] = useState('Vijayawada');
  const [maxBudget, setMaxBudget] = useState(15000000);

  const recommended = properties
    .filter((p) => p.intent !== 'RENT' && p.price <= maxBudget)
    .map((p) => ({
      ...p,
      matchScore: p.city === prefCity ? 94 : 78,
    }))
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 4);

  return (
    <div className="space-y-6">
      <PageHeader title="Geographic Insights & Smart Recommendations" subtitle="Spatial property density and preference-based demo match scores." />
      <PropertyMap properties={properties} heightClass="h-[420px]" />
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold">Property Recommendation Matcher (Demo)</h3>
            <p className="text-xs text-slate-500">Matches published inventory against target city &amp; budget.</p>
          </div>
          <div className="flex gap-2">
            <Select value={prefCity} onChange={(e) => setPrefCity(e.target.value)} className="w-40">
              {SUPPORTED_CITIES.map((c) => <option key={c.city} value={c.city}>{c.city}</option>)}
            </Select>
            <Input
              type="number"
              value={maxBudget}
              onChange={(e) => setMaxBudget(Number(e.target.value) || 10000000)}
              className="w-40"
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {recommended.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
              <Badge variant="success">{p.matchScore}% Demo Match</Badge>
              <p className="mt-1.5 line-clamp-1 font-bold">{p.title}</p>
              <p className="text-slate-500">{p.city} &bull; {formatINR(p.price)}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export const AnalyticsForecastsPage: React.FC = () => {
  const [horizon, setHorizon] = useState('12M');
  const data =
    horizon === '6M'
      ? [
          { period: 'Jan', priceIndex: 102, demandIndex: 78 },
          { period: 'Mar', priceIndex: 105, demandIndex: 82 },
          { period: 'Jun', priceIndex: 108, demandIndex: 86 },
        ]
      : [
          { period: 'Q1 2027', priceIndex: 104, demandIndex: 80 },
          { period: 'Q2 2027', priceIndex: 108, demandIndex: 84 },
          { period: 'Q3 2027', priceIndex: 112, demandIndex: 87 },
          { period: 'Q4 2027', priceIndex: 116, demandIndex: 91 },
        ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investment Analysis & Simulated Forecasts"
        subtitle="Forecast charts below use deterministic placeholder projections (clearly labelled simulated)."
        actions={
          <Select value={horizon} onChange={(e) => setHorizon(e.target.value)} className="w-36">
            <option value="6M">6-Month Horizon</option>
            <option value="12M">12-Month Horizon</option>
          </Select>
        }
      />
      <ChartCard
        title="Simulated Price & Demand Index Forecast"
        type="line"
        data={data}
        xKey="period"
        series={[
          { key: 'priceIndex', label: 'Simulated Price Index', color: '#059669' },
          { key: 'demandIndex', label: 'Simulated Demand Index', color: '#D4AF37' },
        ]}
      />
      <RentalYieldCalculator />
    </div>
  );
};

export const AnalyticsSettingsPage: React.FC = () => (
  <div className="space-y-6">
    <PageHeader title="AI Service Interface & Settings" subtitle="FastAPI ML endpoint configuration readiness." />
    <Card className="space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <span>FastAPI AI Endpoint</span>
        <Badge variant="info">{ENV_CONFIG.aiApiBaseUrl}</Badge>
      </div>
      <div className="flex items-center justify-between">
        <span>Execution Mode</span>
        <Badge variant="gold">{ENV_CONFIG.useMockApi ? 'Deterministic Demo Estimator (Mock)' : 'Live FastAPI Adapter'}</Badge>
      </div>
      <p className="text-slate-500">
        No ML models are trained or fabricated in the browser. Future FastAPI services plug directly into `analyticsService`.
      </p>
    </Card>
    <UserProfileSettingsPage />
  </div>
);
