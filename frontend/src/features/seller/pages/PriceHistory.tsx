import { useEffect, useState } from 'react';
import { backendApiClient } from '@/services/apiClient';
import { formatPrice, priceDifference, type PriceEntry } from './pricingUtils';

interface Props {
  id: string;
  current: number;
  rental: boolean;
  demo?: PriceEntry[];
}

export default function PriceHistory({ id, current, rental, demo }: Props) {
  const [entries, setEntries] = useState<PriceEntry[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const local = demo !== undefined;

  useEffect(() => {
    if (local) return;
    let active = true;
    setEntries(undefined);
    setFailed(false);
    backendApiClient.get<PriceEntry[]>('/seller/properties/' + id + '/price-history').then(result => {
      if (!active) return;
      if (result.success && result.data) setEntries(result.data);
      else setFailed(true);
    });
    return () => { active = false; };
  }, [id, current, local, attempt]);

  const history = demo ?? entries;
  const previous = history?.[0]?.oldPrice;
  return <section className="space-y-3">
    <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 dark:bg-slate-800">
      <div><p className="text-xs">Current {rental ? 'rent' : 'selling price'}</p>
        <strong className="text-lg">{formatPrice(current, rental)}</strong></div>
      {previous !== undefined && <div><p className="text-xs">Previous price</p>
        <strong>{formatPrice(previous, rental)}</strong>
        <p className="text-sm">{priceDifference(previous, current)}</p></div>}
    </div>
    <h3 className="font-semibold">Price history</h3>
    {failed ? <button className="underline" onClick={() => retry(n => n + 1)}>Could not load price history. Retry</button>
      : !history ? <p role="status">Loading price history…</p>
      : !history.length ? <p className="text-sm">No price changes yet.</p>
      : <ol className="max-h-72 overflow-y-auto border-l pl-4 text-sm">
        {history.map(entry => <li key={entry.id} className="relative pb-4">
          <span className="absolute -left-4 top-1 h-2 w-2 rounded-full bg-blue-500" />
          <time dateTime={entry.createdAt} className="text-xs">
            {entry.createdAt.length === 10 ? entry.createdAt : new Date(entry.createdAt).toLocaleString('en-IN')}
          </time>
          {entry.actorId && <span className="text-xs"> · You</span>}
          <p>{formatPrice(entry.oldPrice, rental)} → <strong>{formatPrice(entry.newPrice, rental)}</strong></p>
          <p>{priceDifference(entry.oldPrice, entry.newPrice)}</p>
        </li>)}
      </ol>}
  </section>;
}
