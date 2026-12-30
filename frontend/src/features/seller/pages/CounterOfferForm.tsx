import { useState } from 'react';
import { Button, Input } from '@/components/ui';
import { propertySchema } from './propertyValidation';

interface Props {
  busy: boolean;
  cancel: () => void;
  send: (input: { counterAmount: number; message: string }) => void;
}

export default function CounterOfferForm({ busy, cancel, send }: Props) {
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  return <form noValidate className="space-y-3 rounded-xl border p-4" onSubmit={event => {
    event.preventDefault();
    const value = propertySchema.shape.price.safeParse(Number(amount));
    if (!value.success) return setError('Enter a positive amount with up to two decimal places.');
    if (!message.trim()) return setError('Enter a message for the buyer.');
    setError('');
    send({ counterAmount: value.data, message: message.trim() });
  }}>
    <label className="block text-sm font-medium">Counteroffer amount (₹)
      <Input disabled={busy} type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
    </label>
    <label className="block text-sm font-medium">Message to buyer
      <textarea className="mt-1 block w-full rounded-lg border bg-transparent p-3" disabled={busy}
        rows={3} maxLength={2000} value={message} onChange={e => setMessage(e.target.value)} />
    </label>
    {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={busy}>Send counteroffer</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={cancel}>Cancel</Button>
    </div>
  </form>;
}
