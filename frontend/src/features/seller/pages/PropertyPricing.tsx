import { useState } from 'react';
import { toast } from 'sonner';
import { Button, Input } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';
import type { Listing } from './CreateProperty';
import PriceHistory from './PriceHistory';
import { recordDemoChanges, type Change } from './PropertyUpdateHistory';
import { propertySchema } from './propertyValidation';
import { demoPrices, formatPrice, priceDifference } from './pricingUtils';

type Props = { item: Property; replace?: never } | { item: Listing; replace: (saved: Listing) => void };
const editable = ['DRAFT', 'REJECTED', 'PUBLISHED'];

export default function PropertyPricing({ item, replace }: Props) {
  const current = Number(item.price);
  const rental = 'intent' in item ? item.intent === 'RENT' : item.listingType === 'RENT';
  const status = 'listingStatus' in item ? item.listingStatus : item.status;
  const [amount, setAmount] = useState(String(current));
  const [negotiable, setNegotiable] = useState(item.negotiable);
  const [discount, setDiscount] = useState('5');
  const [saving, setSaving] = useState(false);
  const price = Number(amount);
  const valid = propertySchema.shape.price.safeParse(price).success;
  const dirty = price !== current || negotiable !== item.negotiable;

  function cancel() {
    setAmount(String(current));
    setNegotiable(item.negotiable);
    setDiscount('5');
  }

  async function save() {
    if (!valid) return void toast.error('Enter a positive price with up to two decimal places');
    if (saving || !dirty) return;
    const patch = {
      ...(price !== current ? { price } : {}),
      ...(negotiable !== item.negotiable ? { negotiable } : {}),
    };
    setSaving(true);
    try {
      if (replace) {
        const result = await backendApiClient.patch<Listing>('/seller/properties/' + item.id + '/price', patch);
        if (!result.success || !result.data) throw new Error(result.errors?.[0]?.message || result.error || 'Could not save pricing');
        replace(result.data);
      } else {
        const user = useAuthStore.getState().currentUser;
        const store = usePropertyStore.getState();
        const live = store.properties.find(p => p.id === item.id);
        if (!live || user?.role !== 'SELLER' || live.ownerId !== user.id || !editable.includes(live.listingStatus)) {
          throw new Error('Pricing is unavailable for this property');
        }
        const changes: Change[] = [];
        if (price !== current) changes.push({ field: 'price', previous: current, updated: price });
        if (negotiable !== item.negotiable) changes.push({ field: 'negotiable', previous: item.negotiable, updated: negotiable });
        const result = store.updateProperty(item.id, patch, user.id);
        if (!result.ok) throw new Error(result.message);
        recordDemoChanges(item.id, changes);
      }
      toast.success('Pricing saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save pricing');
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-5">
    {editable.includes(status) ? <form noValidate onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset className="space-y-3" disabled={saving}>
        <label className="block text-sm font-semibold">{rental ? 'Monthly rent (₹)' : 'Selling price (₹)'}
          <Input type="number" min="0.01" step="0.01" value={amount} aria-invalid={!valid}
            onChange={event => setAmount(event.target.value)} />
        </label>
        {!valid && <p role="alert" className="text-sm text-red-600">Enter a positive price with up to two decimal places.</p>}
        {valid && price !== current && <p role="status" className="text-sm">
          {formatPrice(current, rental)} → {formatPrice(price, rental)} · {priceDifference(current, price)}
        </p>}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={negotiable} onChange={event => setNegotiable(event.target.checked)} />
          Negotiable price
        </label>
        <div className="flex items-end gap-2">
          <label className="text-sm">Discount (%)
            <Input type="number" value={discount} min={0} max={40} onChange={e => setDiscount(e.target.value)} />
          </label>
          <Button type="button" variant="outline" onClick={() => {
            const pct = Number(discount);
            if (!discount || !Number.isFinite(pct) || pct < 0 || pct > 40) return toast.error('Use a discount from 0 to 40%');
            setAmount((current * (1 - pct / 100)).toFixed(2));
          }}>Apply discount</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save pricing'}</Button>
          <Button type="button" variant="outline" onClick={cancel}>Cancel</Button>
        </div>
      </fieldset>
    </form> : <p className="text-sm">Pricing is locked for this listing status.</p>}
    <PriceHistory id={item.id} current={current} rental={rental}
      demo={'priceHistory' in item ? demoPrices(item.priceHistory) : undefined} />
  </div>;
}
