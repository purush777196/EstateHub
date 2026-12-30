import { useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui';
import type { updateEnquiry } from './sellerEnquiry.service';

const reply = z.string().trim().min(1, 'Enter a reply').max(2000, 'Use at most 2,000 characters');

interface Props {
  busy: boolean;
  submit: (action: Parameters<typeof updateEnquiry>[1]) => Promise<boolean>;
}

export default function EnquiryReplyForm({ busy, submit }: Props) {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  if (confirm) return <div className="mt-4 space-y-3 border-t pt-4">
    <p>Close this enquiry? You won’t be able to send more replies.</p>
    <div className="flex gap-2">
      <Button disabled={busy} variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
      <Button disabled={busy} variant="danger" onClick={() => submit({ kind: 'close' })}>Confirm close</Button>
    </div>
  </div>;
  return <form className="mt-4 space-y-3 border-t pt-4" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const parsed = reply.safeParse(message);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    if (await submit({ kind: 'reply', message: parsed.data })) setMessage('');
  }}>
    <label className="block text-sm font-semibold">Reply to buyer
      <textarea rows={3} value={message} disabled={busy} maxLength={2000}
        className="mt-1 block w-full rounded-lg border bg-transparent p-3 font-normal"
        onChange={e => { setMessage(e.target.value); setError(''); }} />
    </label>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="flex flex-wrap justify-between gap-2">
      <Button type="button" disabled={busy} variant="outline" onClick={() => setConfirm(true)}>Close enquiry</Button>
      <Button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send reply'}</Button>
    </div>
  </form>;
}
