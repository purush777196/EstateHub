import { DataTable } from '@/components/dashboard';
import { StatusBadge } from '@/components/ui';
import { formatPrice } from './pricingUtils';
import type { SalesReport } from './sellerReports';

export default function SellerSalesHistory({ items }: Pick<SalesReport, 'items'>) {
  if (!items.length) return null;
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold">Completed purchases</h2>
    <DataTable data={items} searchPlaceholder="Search sales" columns={[
      { key: 'purchasedAt', header: 'Purchase date', sortable: true, render: row =>
        new Date(row.purchasedAt).toLocaleDateString('en-IN', { timeZone: 'UTC', dateStyle: 'medium' }) },
      { key: 'propertyTitle', header: 'Property', sortable: true },
      { key: 'city', header: 'City', sortable: true },
      { key: 'buyerName', header: 'Buyer', sortable: true },
      { key: 'amount', header: 'Sale price', sortable: true, sortValue: row => row.amount,
        render: row => formatPrice(row.amount, false) },
      { key: 'status', header: 'Status', render: () => <StatusBadge status="COMPLETED" /> },
    ]} />
  </section>;
}
