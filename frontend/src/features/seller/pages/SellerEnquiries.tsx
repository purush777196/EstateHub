import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import type { BuyerEnquiryRecord } from '@/features/buyer/services/enquiries.service';
import { useAuthStore } from '@/store/authStore';
import EnquiryConversation from './EnquiryConversation';
import EnquiryReplyForm from './EnquiryReplyForm';
import { getEnquiry, listEnquiries, updateEnquiry } from './sellerEnquiry.service';

export default function SellerEnquiries() {
  const seller = useAuthStore(state => state.currentUser);
  return seller?.role === 'SELLER' ? <Inbox key={seller.id} /> : null;
}

function Inbox() {
  const [items, setItems] = useState<BuyerEnquiryRecord[]>([]);
  const [selected, setSelected] = useState<BuyerEnquiryRecord>();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('ALL');
  const [refresh, reload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    listEnquiries().then(rows => {
      if (active) setItems(rows);
    }).catch(error => {
      if (!active) return;
      setFailed(true);
      toast.error(error.message);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  async function open(id: string) {
    setBusy(true);
    try {
      const detail = await getEnquiry(id);
      setSelected(detail);
      setItems(rows => rows.map(row => row.id === id ? detail : row));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not load enquiry');
    } finally { setBusy(false); }
  }

  async function submit(action: Parameters<typeof updateEnquiry>[1]) {
    if (!selected || busy) return false;
    setBusy(true);
    try {
      const saved = await updateEnquiry(selected.id, action);
      setSelected(saved);
      setItems(rows => [saved, ...rows.filter(row => row.id !== saved.id)]);
      toast.success(action.kind === 'close' ? 'Enquiry closed' : 'Reply sent');
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update enquiry');
      await open(selected.id);
      return false;
    } finally { setBusy(false); }
  }

  const pending = items.filter(item => item.status === 'PENDING').length;
  const search = query.trim().toLowerCase();
  const visible = items.filter(item => (status === 'ALL' || item.status === status) &&
    [item.subject, item.propertyTitle, item.buyerName, item.buyerEmail, item.message,
      ...item.responses.map(reply => reply.message)].some(text => text.toLowerCase().includes(search)));

  return <div className="space-y-5">
    <PageHeader title="Buyer Enquiries" subtitle={loading ? 'Loading enquiries…' : failed ? 'Inbox unavailable' : pending + ' unanswered'}
      actions={<Button variant="outline" disabled={busy || loading} onClick={() => reload(n => n + 1)}>Refresh</Button>} />
    <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
      <Input type="search" aria-label="Search enquiries" placeholder="Search buyer, property or message"
        value={query} onChange={e => setQuery(e.target.value)} />
      <Select aria-label="Filter enquiries by status" value={status} onChange={e => setStatus(e.target.value)}>
        <option value="ALL">All statuses</option>
        <option value="PENDING">Pending</option>
        <option value="RESPONDED">Responded</option>
        <option value="CLOSED">Closed</option>
      </Select>
    </div>
    {!loading && (failed ? <p role="alert">Could not load enquiries. Refresh to retry.</p>
      : !visible.length ? <p>No matching enquiries.</p>
      : visible.map(item => <Card key={item.id} className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <strong>{item.buyerName}</strong><StatusBadge status={item.status} />
          </div>
          <p className="truncate text-sm font-medium">{item.propertyTitle} · {item.subject}</p>
          <p className="truncate text-sm">{item.message}</p>
          <p className="text-xs text-slate-500">{item.responses.length} replies · Updated {new Date(item.updatedAt).toLocaleString('en-IN')}</p>
        </div>
        <Button disabled={busy} size="sm" variant="outline" onClick={() => open(item.id)}>View details</Button>
      </Card>))}
    <Modal open={!!selected} onClose={() => !busy && setSelected(undefined)} title="Enquiry details">
      {selected && <>
        <EnquiryConversation item={selected} />
        {selected.status !== 'CLOSED' && <EnquiryReplyForm key={selected.id} busy={busy} submit={submit} />}
      </>}
    </Modal>
  </div>;
}
