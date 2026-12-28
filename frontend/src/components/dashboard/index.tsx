import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button, Card, EmptyState, Input, Pagination, StatusBadge } from '@/components/ui';
import { cn, exportToCSV } from '@/utils';

export const StatCard: React.FC<{
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: string;
  icon: React.ReactNode;
  accent?: 'emerald' | 'gold' | 'navy' | 'amber';
}> = ({ title, value, subtitle, trend, icon, accent = 'emerald' }) => {
  const iconBg = {
    emerald: 'bg-emerald-50 text-[#059669] dark:bg-emerald-950/60 dark:text-emerald-400',
    gold: 'bg-amber-50 text-[#D4AF37] dark:bg-amber-950/60 dark:text-amber-300',
    navy: 'bg-slate-100 text-[#0F172A] dark:bg-slate-800 dark:text-slate-200',
    amber: 'bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300',
  };
  return (
    <Card className="flex items-start justify-between gap-3 transition hover:shadow-luxury">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</p>
        <p className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {value}
        </p>
        {(subtitle || trend) && (
          <div className="mt-1 flex items-center gap-2 text-xs">
            {trend && <span className="font-semibold text-[#059669]">{trend}</span>}
            {subtitle && <span className="truncate text-slate-500 dark:text-slate-400">{subtitle}</span>}
          </div>
        )}
      </div>
      <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', iconBg[accent])}>
        {icon}
      </div>
    </Card>
  );
};

export const ChartCard: React.FC<{
  title: string;
  subtitle?: string;
  type?: 'bar' | 'line';
  data: Record<string, string | number>[];
  xKey: string;
  series: { key: string; label: string; color: string }[];
  action?: React.ReactNode;
}> = ({ title, subtitle, type = 'bar', data, xKey, series, action }) => (
  <Card className="flex flex-col">
    <div className="mb-4 flex items-start justify-between gap-2">
      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        {type === 'line' ? (
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" opacity={0.2} />
            <XAxis dataKey={xKey} tick={{ fontSize: 11 }} stroke="#64748B" />
            <YAxis tick={{ fontSize: 11 }} stroke="#64748B" />
            <Tooltip
              contentStyle={{
                borderRadius: '12px',
                borderColor: '#E2E8F0',
                fontSize: '12px',
              }}
            />
            {series.map((s) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.label}
                stroke={s.color}
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            ))}
          </LineChart>
        ) : (
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#94A3B8" opacity={0.2} />
            <XAxis dataKey={xKey} tick={{ fontSize: 11 }} stroke="#64748B" />
            <YAxis tick={{ fontSize: 11 }} stroke="#64748B" />
            <Tooltip
              contentStyle={{
                borderRadius: '12px',
                borderColor: '#E2E8F0',
                fontSize: '12px',
              }}
            />
            {series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[6, 6, 0, 0]} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  </Card>
);

export interface ColumnDef<T> {
  key: string;
  header: string;
  sortable?: boolean;
  render?: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
}

export function DataTable<T extends Record<string, unknown>>({
  data,
  columns,
  searchPlaceholder = 'Search records...',
  exportFilename,
  pageSize = 8,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  filters,
}: {
  data: T[];
  columns: ColumnDef<T>[];
  searchPlaceholder?: string;
  exportFilename?: string;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  filters?: React.ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? data.filter((row) =>
          Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q)),
        )
      : data;

    if (!sortKey) return list;
    const col = columns.find((c) => c.key === sortKey);
    return [...list].sort((a, b) => {
      const av = col?.sortValue ? col.sortValue(a) : String(a[sortKey] ?? '');
      const bv = col?.sortValue ? col.sortValue(b) : String(b[sortKey] ?? '');
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, query, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filters}
          {exportFilename && filtered.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportToCSV(exportFilename, filtered)}
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          )}
        </div>
      </div>

      {paginated.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:border-slate-800 dark:text-slate-400">
                {columns.map((col) => (
                  <th key={col.key} className="px-3 py-3">
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                      >
                        {col.header}
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {paginated.map((row, idx) => (
                <tr
                  key={String(row.id ?? idx)}
                  className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                >
                  {columns.map((col) => (
                    <td key={col.key} className="px-3 py-3 align-middle text-slate-700 dark:text-slate-300">
                      {col.render ? col.render(row) : String(row[col.key] ?? '-')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
    </Card>
  );
}

export const ActivityFeed: React.FC<{
  items: { id: string; title: string; subtitle: string; time: string; status?: string }[];
}> = ({ items }) => (
  <div className="space-y-3">
    {items.map((item) => (
      <div
        key={item.id}
        className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {item.status && <StatusBadge status={item.status} />}
          <span className="text-[11px] text-slate-400">{item.time}</span>
        </div>
      </div>
    ))}
  </div>
);

export const QuickActions: React.FC<{
  actions: { label: string; onClick: () => void; icon: React.ReactNode; variant?: 'primary' | 'secondary' | 'outline' }[];
}> = ({ actions }) => (
  <div className="flex flex-wrap gap-2.5">
    {actions.map((act) => (
      <Button key={act.label} variant={act.variant ?? 'outline'} size="sm" onClick={act.onClick}>
        {act.icon}
        {act.label}
      </Button>
    ))}
  </div>
);
