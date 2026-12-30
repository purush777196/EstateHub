import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, EmptyState, Input } from '@/components/ui';
import { ENV_CONFIG } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { exportToCSV } from '@/utils';
import { formatPrice } from './pricingUtils';
import SalesRevenueChart from './SalesRevenueChart';
import SellerSalesHistory from './SellerSalesHistory';
import { loadReport, type AnalyticsReport, type Range, type SalesReport } from './sellerReports';

const allTime = { from: '', to: '' };
type Mode = 'sales' | 'analytics';

function Metric({ label, value }: { label: string; value: string | number }) {
  return <Card>
    <p className="text-sm text-slate-500">{label}</p>
    <p className="mt-1 break-words text-xl font-bold tabular-nums">{value}</p>
  </Card>;
}

function Performance({ report }: { report: AnalyticsReport }) {
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold">Best-performing properties</h2>
    <p className="text-sm">Ranked by completed revenue, then enquiries and views.</p>
    {!report.performance.length
      ? <EmptyState title="No listing activity" description="Try another date range or check back after a listing receives activity." />
      : <DataTable data={report.performance} searchPlaceholder="Search properties" columns={[
        { key: 'propertyTitle', header: 'Property', sortable: true },
        { key: 'views', header: 'Views', sortable: true, sortValue: row => row.views },
        { key: 'enquiries', header: 'Enquiries', sortable: true, sortValue: row => row.enquiries },
        { key: 'sales', header: 'Sales', sortable: true, sortValue: row => row.sales },
        { key: 'revenue', header: 'Revenue', sortable: true, sortValue: row => row.revenue,
          render: row => formatPrice(row.revenue, false) },
      ]} />}
  </section>;
}

function exportReport(report: SalesReport | AnalyticsReport) {
  const safe = (text: string) => /^\s*[=+@-]/.test(text) ? "'" + text : text;
  if ('items' in report) {
    exportToCSV('seller-sales', report.items.map(row => ({
      date: row.purchasedAt.slice(0, 10), property: safe(row.propertyTitle), city: safe(row.city),
      buyer: safe(row.buyerName), amount_INR: row.amount, purchaseId: row.id,
    })));
  } else {
    exportToCSV('seller-performance', report.performance.map(row => ({
      property: safe(row.propertyTitle), views: row.views, enquiries: row.enquiries,
      sales: row.sales, revenue_INR: row.revenue,
    })));
  }
}

function Report({ mode, sellerId }: { mode: Mode; sellerId: string }) {
  const [draft, setDraft] = useState<Range>(allTime);
  const [range, setRange] = useState<Range>(allTime);
  const [report, setReport] = useState<SalesReport | AnalyticsReport>();
  const [error, setError] = useState('');
  const invalid = Boolean(draft.from && draft.to && draft.from > draft.to);
  useEffect(() => {
    let active = true;
    setError('');
    setReport(undefined);
    loadReport(mode, sellerId, range).then(data => {
      if (active) setReport(data);
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load report');
    });
    return () => { active = false; };
  }, [mode, sellerId, range]);

  const analytics = report && 'performance' in report ? report : undefined;
  const rows = report && ('items' in report ? report.items : report.performance);
  return <div className="space-y-5">
    <PageHeader title={mode === 'sales' ? 'Sales history' : 'Listing analytics'}
      subtitle={ENV_CONFIG.useMockApi ? 'Demo data · Confirmed and completed purchases only.' : 'Revenue includes confirmed and completed purchases only.'}
      actions={<Button variant="outline" disabled={!rows?.length} onClick={() => report && exportReport(report)}>Export CSV</Button>} />
    <form className="flex flex-wrap items-end gap-3" onSubmit={e => {
      e.preventDefault();
      if (!invalid) setRange({ ...draft });
    }}>
      <label className="text-sm">From<Input type="date" value={draft.from}
        onChange={e => setDraft({ ...draft, from: e.target.value })} /></label>
      <label className="text-sm">To<Input type="date" value={draft.to}
        onChange={e => setDraft({ ...draft, to: e.target.value })} /></label>
      <Button type="submit" disabled={invalid}>Apply dates</Button>
      <Button type="button" variant="outline" onClick={() => { setDraft(allTime); setRange({ ...allTime }); }}>All time</Button>
      {invalid && <p role="alert" className="text-sm text-red-600">Start date must be on or before the end date.</p>}
    </form>
    <p className="text-sm">Activity · {range.from || 'Beginning'} to {range.to || 'latest'} (UTC, inclusive)</p>
    {error ? <EmptyState title="Report unavailable" description={error}
      action={<Button onClick={() => setRange({ ...range })}>Retry</Button>} />
      : !report ? <p role="status">Loading seller report…</p> : <>
        <div className={'grid gap-4 sm:grid-cols-2' + (analytics ? ' xl:grid-cols-4' : '')}>
          <Metric label="Total sales revenue" value={formatPrice(report.totalRevenue, false)} />
          <Metric label="Properties sold" value={report.soldPropertyCount} />
          {analytics && <>
            <Metric label="Active listings now" value={analytics.activeListings} />
            <Metric label="Pending approval now" value={analytics.pendingListings} />
            <Metric label="Property views" value={analytics.views} />
            <Metric label="Buyer enquiries" value={analytics.enquiries} />
            <Metric label="Converted enquiries" value={analytics.converted} />
            <Metric label="Enquiry-to-sale conversion" value={analytics.conversionRate.toFixed(2) + '%'} />
          </>}
        </div>
        {analytics && <div className="space-y-1 text-xs text-slate-500">
          <p>Conversion counts one sale per buyer and property after an enquiry, divided by all enquiries in the period.</p>
          <p>{range.from || range.to ? 'Filtered views count retained last views per buyer and property.'
            : 'All-time views use the larger of the listing counter and retained view records for each property.'}</p>
        </div>}
        <SalesRevenueChart monthly={report.monthly} />
        {'items' in report ? <SellerSalesHistory items={report.items} /> : <Performance report={report} />}
      </>}
  </div>;
}

export default function SellerAnalytics({ mode }: { mode: Mode }) {
  const user = useAuthStore(state => state.currentUser);
  return user?.role === 'SELLER' ? <Report key={user.id + mode} sellerId={user.id} mode={mode} /> : null;
}
