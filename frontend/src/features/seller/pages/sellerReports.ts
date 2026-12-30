import { purchasesService } from '@/features/buyer/services/purchases.service';
import { readTimestampMap } from '@/features/buyer/services/viewHistory.service';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';

export type Range = { from: string; to: string };
export type Month = { month: string; sales: number; revenue: number };
type Totals = { totalRevenue: number; soldPropertyCount: number; monthly: Month[] };
type Sale = { id: string; propertyTitle: string; city: string; buyerName: string; purchasedAt: string; amount: number };
type Performance = { propertyId: string; propertyTitle: string; views: number; enquiries: number; sales: number; revenue: number };
export type SalesReport = Totals & { items: Sale[] };
export type AnalyticsReport = Totals & {
  activeListings: number; pendingListings: number; views: number; enquiries: number;
  converted: number; conversionRate: number; performance: Performance[];
};

export async function loadReport(
  mode: 'sales' | 'analytics', sellerId: string, range: Range,
): Promise<SalesReport | AnalyticsReport> {
  if (ENV_CONFIG.useMockApi) return demoReport(mode, sellerId, range);
  const query = new URLSearchParams();
  if (range.from) query.set('from', range.from);
  if (range.to) query.set('to', range.to);
  const path = mode === 'sales' ? '/seller/sales-history' : '/seller/analytics';
  const result = await backendApiClient.get<SalesReport | AnalyticsReport>(path + (query.toString() ? '?' + query.toString() : ''));
  if (!result.success || !result.data) throw new Error(result.error || 'Could not load report');
  return result.data;
}

async function demoReport(mode: 'sales' | 'analytics', sellerId: string, { from, to }: Range): Promise<SalesReport | AnalyticsReport> {
  const inRange = (date: string) => (!from || date.slice(0, 10) >= from) && (!to || date.slice(0, 10) <= to);
  const { properties, enquiries } = usePropertyStore.getState();
  const owned = properties.filter(p => p.ownerId === sellerId);
  const timestamps = readTimestampMap();
  const purchases = await purchasesService.listPurchases(true);
  const sales = (purchases.data?.items ?? []).filter(p => p.sellerId === sellerId &&
    p.bookingStatus === 'CONFIRMED' && p.purchaseStatus === 'COMPLETED' && inRange(p.purchasedAt))
    .sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt));
  const months = new Map<string, Month>();
  const money = (amount: number) => Math.round(amount * 100) / 100;
  for (const sale of sales) {
    const key = sale.purchasedAt.slice(0, 7);
    const month = months.get(key) ?? { month: key, sales: 0, revenue: 0 };
    month.sales++;
    month.revenue = money(month.revenue + sale.agreedAmount);
    months.set(key, month);
  }
  const totals = {
    totalRevenue: money(sales.reduce((total, sale) => total + sale.agreedAmount, 0)),
    soldPropertyCount: new Set(sales.map(s => s.propertyId)).size,
    monthly: [...months.values()].reverse(),
  };
  if (mode === 'sales') return {
    ...totals,
    items: sales.map(s => ({
      id: s.id, propertyTitle: s.propertyTitle, city: s.propertyCity, buyerName: s.buyerName,
      purchasedAt: s.purchasedAt, amount: s.agreedAmount,
    })),
  };
  let converted = 0;
  const rows = owned.map(p => {
    const leads = enquiries.filter(e => e.propertyId === p.id && inRange(e.createdAt));
    const deals = sales.filter(s => s.propertyId === p.id);
    converted += new Set(deals.filter(s => leads.some(e => e.buyerId === s.buyerId &&
      e.createdAt.slice(0, 10) <= s.purchasedAt.slice(0, 10))).map(s => s.buyerId)).size;
    const recorded = timestamps[p.id] && inRange(timestamps[p.id]) ? 1 : 0;
    return {
      propertyId: p.id, propertyTitle: p.title, enquiries: leads.length, sales: deals.length,
      views: from || to ? recorded : Math.max(recorded, p.viewsCount),
      revenue: money(deals.reduce((total, sale) => total + sale.agreedAmount, 0)),
    };
  });
  const count = rows.reduce((n, row) => n + row.enquiries, 0);
  return {
    ...totals,
    activeListings: owned.filter(p => p.listingStatus === 'PUBLISHED').length,
    pendingListings: owned.filter(p => p.listingStatus === 'PENDING_APPROVAL').length,
    views: rows.reduce((n, row) => n + row.views, 0), enquiries: count, converted,
    conversionRate: count ? Number((100 * converted / count).toFixed(2)) : 0,
    performance: rows.filter(r => r.views || r.enquiries || r.sales)
      .sort((a, b) => b.revenue - a.revenue || b.enquiries - a.enquiries || b.views - a.views),
  };
}
