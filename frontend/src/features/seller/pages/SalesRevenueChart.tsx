import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard } from '@/components/dashboard';
import { Card, EmptyState } from '@/components/ui';
import { formatINRCompact } from '@/utils';
import { formatPrice } from './pricingUtils';
import type { Month } from './sellerReports';

export function chartMonths(monthly: Month[]) {
  if (!monthly.length) return [];
  const entries = new Map(monthly.map(row => [row.month, row]));
  const cursor = new Date(monthly[0].month + '-01T00:00:00Z');
  const end = monthly[monthly.length - 1].month;
  const rows: Month[] = [];
  while (cursor.toISOString().slice(0, 7) <= end) {
    const month = cursor.toISOString().slice(0, 7);
    rows.push(entries.get(month) ?? { month, sales: 0, revenue: 0 });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return rows;
}

export default function SalesRevenueChart({ monthly }: { monthly: Month[] }) {
  if (!monthly.length) return <EmptyState title="No completed sales" description="Confirmed purchases appear here once completed." />;
  const data = chartMonths(monthly);
  return <div className="grid gap-5 lg:grid-cols-2">
    <ChartCard title="Monthly sales" data={data} xKey="month"
      series={[{ key: 'sales', label: 'Completed sales', color: '#059669' }]} />
    <Card className="min-w-0">
      <h3 className="mb-4 font-bold">Monthly revenue (INR)</h3>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={formatINRCompact} width={82} tick={{ fontSize: 11 }} />
            <Tooltip formatter={value => formatPrice(Number(value), false)} />
            <Line name="Revenue" dataKey="revenue" stroke="#b7791f" strokeWidth={3} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  </div>;
}
