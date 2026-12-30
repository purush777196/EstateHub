import React, { useEffect, useState } from 'react';
import { Handshake } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input, Select, Textarea } from '@/components/ui';
import {
  createOfferFormSchema,
  offersService,
  type BuyerOfferRecord,
  type CreateOfferInput,
} from '@/features/buyer/services/offers.service';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

export interface PurchaseOfferFormProps {
  propertyId?: string;
  askingPrice?: number;
  onSubmitOffer?: (input: CreateOfferInput) => Promise<BuyerOfferRecord | null>;
  onSubmitted?: (offer: BuyerOfferRecord) => void;
}

export const PurchaseOfferForm: React.FC<PurchaseOfferFormProps> = ({
  propertyId: fixedPropertyId,
  askingPrice: fixedAskingPrice,
  onSubmitOffer,
  onSubmitted,
}) => {
  const properties = usePropertyStore((s) => s.properties);
  const saleProperties = properties.filter((p) => p.intent !== 'RENT');

  const [selectedPropertyId, setSelectedPropertyId] = useState(
    fixedPropertyId ?? saleProperties[0]?.id ?? '',
  );
  const selectedProperty = saleProperties.find(
    (p) => p.id === (fixedPropertyId ?? selectedPropertyId),
  );
  const effectiveAskingPrice = fixedAskingPrice ?? selectedProperty?.price ?? 0;

  const [offerAmount, setOfferAmount] = useState(
    effectiveAskingPrice > 0 ? String(Math.round(effectiveAskingPrice * 0.95)) : '',
  );
  const [message, setMessage] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (fixedPropertyId) {
      setSelectedPropertyId(fixedPropertyId);
    }
  }, [fixedPropertyId]);

  useEffect(() => {
    if (effectiveAskingPrice > 0 && !offerAmount) {
      setOfferAmount(String(Math.round(effectiveAskingPrice * 0.95)));
    }
  }, [effectiveAskingPrice, offerAmount]);

  const activePropertyId = fixedPropertyId ?? selectedPropertyId;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = {
      propertyId: activePropertyId,
      offerAmount: Number(offerAmount),
      message: message.trim() || undefined,
    };

    const parsed = createOfferFormSchema.safeParse(candidate);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? 'Enter a valid positive offer amount.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    setValidationError(null);
    setSubmitting(true);

    if (onSubmitOffer) {
      const created = await onSubmitOffer(parsed.data);
      setSubmitting(false);
      if (created) {
        setMessage('');
        onSubmitted?.(created);
      }
      return;
    }

    const res = await offersService.createOffer(parsed.data);
    setSubmitting(false);

    if (res.success && res.data) {
      toast.success(res.message || 'Purchase offer submitted successfully.');
      setMessage('');
      onSubmitted?.(res.data);
    } else {
      const errMsg = res.error || 'Failed to submit purchase offer.';
      setValidationError(errMsg);
      toast.error(errMsg);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3" noValidate>
      {!fixedPropertyId && (
        <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span>Sale Property</span>
          <Select
            aria-label="Sale Property"
            value={selectedPropertyId}
            disabled={submitting}
            onChange={(e) => {
              const nextId = e.target.value;
              const nextProp = saleProperties.find((p) => p.id === nextId);
              setValidationError(null);
              setSelectedPropertyId(nextId);
              if (nextProp) {
                setOfferAmount(String(Math.round(nextProp.price * 0.95)));
              }
            }}
          >
            {saleProperties.slice(0, 20).map((prop) => (
              <option key={prop.id} value={prop.id}>
                {prop.title} ({formatINR(prop.price)})
              </option>
            ))}
          </Select>
        </label>
      )}

      {effectiveAskingPrice > 0 && (
        <p className="text-xs text-slate-500">
          Asking Price: <strong>{formatINR(effectiveAskingPrice)}</strong>
        </p>
      )}

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Offer Amount (INR)</span>
        <Input
          type="number"
          min={1}
          aria-label="Offer Amount"
          placeholder="e.g. 7800000"
          value={offerAmount}
          disabled={submitting}
          onChange={(e) => {
            setValidationError(null);
            setOfferAmount(e.target.value);
          }}
        />
      </label>

      <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
        <span>Message / Offer Terms (Optional)</span>
        <Textarea
          rows={2}
          aria-label="Offer Message"
          placeholder="Optional financing terms, closing timeline, or notes..."
          value={message}
          disabled={submitting}
          onChange={(e) => {
            setValidationError(null);
            setMessage(e.target.value);
          }}
        />
      </label>

      {validationError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {validationError}
        </p>
      )}

      <Button type="submit" variant="secondary" className="w-full" disabled={submitting}>
        <Handshake className="h-4 w-4" /> {submitting ? 'Submitting...' : 'Submit Offer'}
      </Button>
    </form>
  );
};
