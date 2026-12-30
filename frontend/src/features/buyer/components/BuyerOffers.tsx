import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Handshake, History, MessageSquareReply, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui';
import { NegotiationTimeline } from '@/features/buyer/components/NegotiationTimeline';
import { PurchaseOfferForm } from '@/features/buyer/components/PurchaseOfferForm';
import {
  isOfferEligibleForWithdraw,
  offersService,
  type BuyerOfferRecord,
  type CreateOfferInput,
} from '@/features/buyer/services/offers.service';
import { formatINR } from '@/utils';

export const BuyerOffers: React.FC = () => {
  const [offers, setOffers] = useState<BuyerOfferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [timelineOffer, setTimelineOffer] = useState<BuyerOfferRecord | null>(null);
  const [counterOfferTarget, setCounterOfferTarget] = useState<BuyerOfferRecord | null>(null);
  const [revisedAmount, setRevisedAmount] = useState('');
  const [counterMessage, setCounterMessage] = useState('');
  const [counterError, setCounterError] = useState<string | null>(null);

  const fetchOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await offersService.listOffers();
    if (res.success && res.data) {
      setOffers(res.data.items);
    } else {
      setError(res.error || 'Failed to load purchase offers.');
      setOffers([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchOffers();
  }, [fetchOffers]);

  const handleSubmitOffer = async (input: CreateOfferInput): Promise<BuyerOfferRecord | null> => {
    const res = await offersService.createOffer(input);
    if (res.success && res.data) {
      toast.success(res.message || 'Purchase offer submitted.');
      setCreateModalOpen(false);
      await fetchOffers();
      return res.data;
    }
    toast.error(res.error || 'Unable to submit purchase offer.');
    return null;
  };

  const handleWithdraw = async (offerId: string) => {
    const res = await offersService.withdrawOffer(offerId);
    if (res.success) {
      toast.success(res.message || 'Offer withdrawn.');
      await fetchOffers();
    } else {
      toast.error(res.error || 'Failed to withdraw offer.');
    }
  };

  const openCounterModal = (offer: BuyerOfferRecord) => {
    setCounterOfferTarget(offer);
    setRevisedAmount(
      offer.counterAmount ? String(offer.counterAmount) : String(offer.offerAmount),
    );
    setCounterMessage('');
    setCounterError(null);
  };

  const handleCounterAction = async (action: 'ACCEPT' | 'REJECT' | 'COUNTER') => {
    if (!counterOfferTarget) return;
    setCounterError(null);

    const payload =
      action === 'COUNTER'
        ? {
            action,
            counterAmount: Number(revisedAmount),
            message: counterMessage.trim() || undefined,
          }
        : {
            action,
            message: counterMessage.trim() || undefined,
          };

    const res = await offersService.respondToCounteroffer(counterOfferTarget.id, payload);
    if (res.success) {
      toast.success(res.message || 'Response recorded.');
      setCounterOfferTarget(null);
      await fetchOffers();
    } else {
      const msg = res.error || 'Unable to respond to counteroffer.';
      setCounterError(msg);
      toast.error(msg);
    }
  };

  const openTimeline = async (offer: BuyerOfferRecord) => {
    const res = await offersService.getOfferById(offer.id);
    if (res.success && res.data) {
      setTimelineOffer(res.data);
    } else {
      setTimelineOffer(offer);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Offers & Negotiations (${offers.length})`}
        subtitle="Submit purchase offers, respond to counteroffers, and track negotiation history."
        actions={
          <Button variant="secondary" onClick={() => setCreateModalOpen(true)}>
            <Handshake className="h-4 w-4" /> Make Offer
          </Button>
        }
      />

      {loading ? (
        <div className="space-y-3" aria-label="Loading offers">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : error ? (
        <ErrorState
          title="Offers Unavailable"
          message={error}
          onRetry={() => void fetchOffers()}
        />
      ) : offers.length === 0 ? (
        <EmptyState
          title="No purchase offers yet"
          description="Submit an offer on any sale property to start negotiating with the seller."
          action={
            <Button variant="secondary" onClick={() => setCreateModalOpen(true)}>
              <Handshake className="h-4 w-4" /> Make Offer
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {offers.map((offer) => {
            const canWithdraw = isOfferEligibleForWithdraw(offer.status);
            const isCountered = offer.status === 'COUNTERED';
            return (
              <Card
                key={offer.id}
                className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {offer.propertyTitle}
                    </h4>
                    <StatusBadge status={offer.status} />
                    {offer.propertyCity && <Badge>{offer.propertyCity}</Badge>}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      Asking: <strong>{formatINR(offer.askingPrice)}</strong>
                    </span>
                    <span className="text-[#059669]">
                      Your Offer: <strong>{formatINR(offer.offerAmount)}</strong>
                    </span>
                    {offer.counterAmount !== undefined && (
                      <span className="text-amber-700 dark:text-amber-300">
                        Counteroffer: <strong>{formatINR(offer.counterAmount)}</strong>
                      </span>
                    )}
                    <span>Seller: {offer.sellerName}</span>
                  </div>

                  {offer.message && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Terms: {offer.message}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isCountered && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => openCounterModal(offer)}
                    >
                      <MessageSquareReply className="h-3.5 w-3.5" /> Respond to Counter
                    </Button>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void openTimeline(offer)}
                  >
                    <History className="h-3.5 w-3.5" /> Negotiation History ({offer.timeline.length})
                  </Button>

                  {canWithdraw && (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={() => void handleWithdraw(offer.id)}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Withdraw
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Make Purchase Offer"
      >
        <PurchaseOfferForm onSubmitOffer={handleSubmitOffer} />
      </Modal>

      <Modal
        open={Boolean(counterOfferTarget)}
        onClose={() => setCounterOfferTarget(null)}
        title={`Respond to Counteroffer: ${counterOfferTarget?.propertyTitle ?? ''}`}
      >
        {counterOfferTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
              <div>
                <p className="text-slate-500">Your Previous Offer</p>
                <p className="font-bold text-slate-900 dark:text-white">
                  {formatINR(counterOfferTarget.offerAmount)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Seller Counteroffer</p>
                <p className="font-bold text-[#059669]">
                  {formatINR(counterOfferTarget.counterAmount ?? counterOfferTarget.offerAmount)}
                </p>
              </div>
            </div>

            <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Revised Counter Amount (INR, if countering)</span>
              <Input
                type="number"
                min={1}
                aria-label="Revised Counter Amount"
                value={revisedAmount}
                onChange={(e) => {
                  setCounterError(null);
                  setRevisedAmount(e.target.value);
                }}
              />
            </label>

            <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Response Note (Optional)</span>
              <Textarea
                rows={2}
                aria-label="Counteroffer Response Note"
                placeholder="Add terms or comments for the seller..."
                value={counterMessage}
                onChange={(e) => setCounterMessage(e.target.value)}
              />
            </label>

            {counterError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
              >
                {counterError}
              </p>
            )}

            <div className="grid gap-2 sm:grid-cols-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCounterAction('ACCEPT')}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Accept Counter
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => void handleCounterAction('COUNTER')}
              >
                Send Counter
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => void handleCounterAction('REJECT')}
              >
                Decline
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(timelineOffer)}
        onClose={() => setTimelineOffer(null)}
        title={`Negotiation History: ${timelineOffer?.propertyTitle ?? ''}`}
      >
        {timelineOffer && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Asking: <strong>{formatINR(timelineOffer.askingPrice)}</strong> &bull; Current:{' '}
                <strong className="text-[#059669]">{formatINR(timelineOffer.offerAmount)}</strong>
              </span>
              <StatusBadge status={timelineOffer.status} />
            </div>
            <NegotiationTimeline events={timelineOffer.timeline} />
          </div>
        )}
      </Modal>
    </div>
  );
};
