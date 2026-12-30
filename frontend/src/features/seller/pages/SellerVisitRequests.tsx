import { useState } from 'react';
import { PageHeader } from '@/components/common';
import { Button, Card, StatusBadge } from '@/components/ui';
import { AVAILABLE_VISIT_SLOTS, getTodayIsoDate, type BuyerVisitRecord } from '@/features/buyer/services/visits.service';
import { useAuthStore } from '@/store/authStore';
import { decideVisit, loadVisits, useSellerRequests, type VisitAction } from './sellerNegotiation';

const slotIndex = (slot: string) => AVAILABLE_VISIT_SLOTS.findIndex(value => value === slot);

function Calendar({ visits }: { visits: BuyerVisitRecord[] }) {
  const today = getTodayIsoDate();
  const upcoming = visits.flatMap(visit => {
    const slot = visit.status === 'RESCHEDULED' ? visit.original : visit;
    return slot?.status === 'CONFIRMED' && slot.scheduledDate >= today
      ? [{ ...visit, scheduledDate: slot.scheduledDate, timeSlot: slot.timeSlot }] : [];
  }).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || slotIndex(a.timeSlot) - slotIndex(b.timeSlot));
  const [selected, select] = useState('');
  const day = selected || upcoming[0]?.scheduledDate || today;
  const month = new Date(day.slice(0, 7) + '-01T00:00:00Z');
  const dates = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  function move(offset: number) {
    month.setUTCMonth(month.getUTCMonth() + offset);
    select(month.toISOString().slice(0, 10));
  }
  return <Card className="space-y-4">
    <h2 className="font-semibold">Upcoming visit calendar</h2>
    <div className="flex items-center justify-between">
      <Button size="sm" variant="outline" aria-label="Previous month" onClick={() => move(-1)}>‹</Button>
      <strong>{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</strong>
      <Button size="sm" variant="outline" aria-label="Next month" onClick={() => move(1)}>›</Button>
    </div>
    <div className="grid grid-cols-7 gap-1 text-center text-xs">
      {['Su','Mo','Tu','We','Th','Fr','Sa'].map(label => <span key={label}>{label}</span>)}
      {Array.from({ length: dates }, (_, i) => {
        const date = day.slice(0, 8) + String(i + 1).padStart(2, '0');
        const count = upcoming.filter(v => v.scheduledDate === date).length;
        return <button key={date} style={i === 0 ? { gridColumnStart: month.getUTCDay() + 1 } : undefined}
          aria-pressed={date === day} aria-label={date + ', ' + count + ' visits'} onClick={() => select(date)}
          className={'rounded-lg py-2 ' + (date === day ? 'bg-emerald-700 text-white'
            : count ? 'bg-emerald-100 font-bold text-emerald-900' : 'hover:bg-slate-100 dark:hover:bg-slate-800')}>
          {i + 1}{count > 0 && ' •'}
        </button>;
      })}
    </div>
    <p className="text-xs">• Confirmed visits, including original slots held during review</p>
    <h3 className="font-semibold">{day}</h3>
    {!upcoming.some(v => v.scheduledDate === day) && <p className="text-sm">No confirmed visits for this day.</p>}
    {upcoming.filter(v => v.scheduledDate === day).map(v => <div key={v.id} className="border-t pt-2 text-sm">
      <strong>{v.timeSlot}</strong> · {v.buyerName}<p>{v.propertyTitle}</p>
    </div>)}
  </Card>;
}

export default function SellerVisitRequests() {
  const user = useAuthStore(state => state.currentUser);
  return user?.role === 'SELLER' ? <Visits key={user.id} /> : null;
}

function Visits() {
  const { items, busy, loading, failed, reload, save } = useSellerRequests(loadVisits);
  const pending = (v: BuyerVisitRecord) => v.status === 'REQUESTED' || v.status === 'RESCHEDULED';
  const rows = [...items].sort((a, b) => Number(pending(b)) - Number(pending(a)) ||
    a.scheduledDate.localeCompare(b.scheduledDate) || slotIndex(a.timeSlot) - slotIndex(b.timeSlot));
  return <div className="space-y-5">
    <PageHeader title="Visit Appointments" subtitle="Review requests and manage confirmed property visits."
      actions={<Button variant="outline" disabled={busy || loading} onClick={reload}>Refresh</Button>} />
    {loading ? <p role="status">Loading visits…</p> : failed ? <p role="alert">Could not load visits. Refresh to retry.</p>
      : <div className="grid items-start gap-5 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          {!rows.length && <p>No visit requests yet.</p>}
          {rows.map(v => {
            const moving = v.status === 'RESCHEDULED';
            const respond = (action: VisitAction) => save(() => decideVisit(v.id, action),
              action === 'COMPLETE' ? 'Visit completed' : action === 'CONFIRM' ? 'Visit confirmed'
                : moving ? 'Rescheduling declined. Original visit retained.' : 'Visit rejected');
            return <Card key={v.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{v.propertyTitle}</strong>
                <StatusBadge status={v.sellerDecision === 'REJECTED' ? 'REJECTED' : v.status} />
              </div>
              <p className="text-sm">{v.buyerName} · {v.visitType === 'VIRTUAL' ? 'Virtual' : 'In person'} · {v.propertyCity}</p>
              {v.original && <p className="text-sm">Original visit · {v.original.scheduledDate} at {v.original.timeSlot}</p>}
              <p className="font-semibold">{moving && 'Requested change · '}{v.scheduledDate} at {v.timeSlot}</p>
              {v.notes && <p className="break-words text-sm">{v.notes}</p>}
              {v.sellerDecision === 'RESCHEDULE_REJECTED' && <p className="text-sm">Rescheduling declined · Original slot retained</p>}
              {pending(v) && <div className="flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => respond('CONFIRM')}>{moving ? 'Approve reschedule' : 'Confirm visit'}</Button>
                <Button disabled={busy} variant="danger" onClick={() => respond('REJECT')}>{moving ? 'Reject reschedule' : 'Reject visit'}</Button>
              </div>}
              {v.status === 'CONFIRMED' && <Button variant="outline" disabled={busy} onClick={() => respond('COMPLETE')}>Complete visit</Button>}
            </Card>;
          })}
        </div>
        <Calendar visits={items} />
      </div>}
  </div>;
}
