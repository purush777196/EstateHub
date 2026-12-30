import { useState } from 'react';
import { PageHeader } from '@/components/common';
import { Button, Card, StatusBadge } from '@/components/ui';
import { NegotiationTimeline } from '@/features/buyer/components/NegotiationTimeline';
import { useAuthStore } from '@/store/authStore';
import CounterOfferForm from './CounterOfferForm';
import { decideOffer, loadOffers, useSellerRequests, type OfferAction } from './sellerNegotiation';
import { formatPrice } from './pricingUtils';

export default function SellerOffers() {
  const user = useAuthStore(state => state.currentUser);
  return user?.role === 'SELLER' ? <Offers key={user.id} /> : null;
}

function Offers() {
  const { items, busy, loading, failed, reload, save } = useSellerRequests(loadOffers);
  const [counter, setCounter] = useState('');
  const eligible = (status: string) => status === 'SUBMITTED' || status === 'UNDER_REVIEW';

  async function respond(id: string, action: OfferAction) {
    const message = action === 'ACCEPT' ? 'Offer accepted' : action === 'REJECT' ? 'Offer rejected' : 'Counteroffer sent';
    if (await save(() => decideOffer(id, action), message)) setCounter('');
  }

  return <div className="space-y-5">
    <PageHeader title="Received Purchase Offers" subtitle="Review buyer offers and track each negotiation."
      actions={<Button variant="outline" disabled={busy || loading} onClick={reload}>Refresh</Button>} />
    {loading ? <p role="status">Loading offers…</p> : failed ? <p role="alert">Could not load offers. Refresh to retry.</p>
      : !items.length ? <p>No offers received yet.</p>
      : items.map(item => <Card key={item.id} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{item.propertyTitle}</h2>
          <StatusBadge status={item.status} />
        </div>
        <p className="text-sm">{item.buyerName} · {new Date(item.createdAt).toLocaleDateString('en-IN')}</p>
        <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div>Asking price<strong className="block">{formatPrice(item.askingPrice, false)}</strong></div>
          <div>Buyer offer<strong className="block">{formatPrice(item.offerAmount, false)}</strong></div>
          {item.counterAmount != null && <div>Counteroffer<strong className="block">{formatPrice(item.counterAmount, false)}</strong></div>}
        </div>
        {item.message && <p className="whitespace-pre-wrap break-words text-sm">{item.message}</p>}
        <details>
          <summary className="mb-3 cursor-pointer text-sm font-semibold">Negotiation history ({item.timeline.length})</summary>
          <NegotiationTimeline events={item.timeline} />
        </details>
        {eligible(item.status) && (counter === item.id
          ? <CounterOfferForm busy={busy} cancel={() => setCounter('')} send={data => respond(item.id, data)} />
          : <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => respond(item.id, 'ACCEPT')}>Accept offer</Button>
            <Button variant="outline" disabled={busy} onClick={() => setCounter(item.id)}>Counteroffer</Button>
            <Button variant="danger" disabled={busy} onClick={() => respond(item.id, 'REJECT')}>Reject offer</Button>
          </div>)}
        {item.status === 'COUNTERED' && <p className="text-sm">Awaiting buyer response</p>}
      </Card>)}
  </div>;
}
