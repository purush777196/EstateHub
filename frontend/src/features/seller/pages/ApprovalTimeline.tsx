import { useEffect, useState } from 'react';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';
import ApprovalStatusBadge from './ApprovalStatusBadge';

interface Event {
  id: string;
  status: string;
  reason?: string | null;
  createdAt: string;
}

interface Summary {
  status: string;
  rejectionReason?: string | null;
  submittedAt?: string | null;
}

export default function ApprovalTimeline({ id, status }: { id: string; status: string }) {
  const [details, setDetails] = useState<{ summary: Summary; events: Event[] }>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const reviews = usePropertyStore(state => state.verifications);

  useEffect(() => {
    if (ENV_CONFIG.useMockApi) {
      const records = reviews.filter(review => review.propertyId === id);
      const events: Event[] = [];
      for (const record of records) {
        if (record.decidedAt) events.push({
          id: record.id + '-decision', status: record.status === 'VERIFIED' ? 'APPROVED' : 'REJECTED',
          createdAt: record.decidedAt, reason: record.decisionReason,
        });
        events.push({ id: record.id, status: 'PENDING_APPROVAL', createdAt: record.submittedAt });
      }
      setDetails({ summary: { status, rejectionReason: records[0]?.decisionReason, submittedAt: records[0]?.submittedAt }, events });
      return;
    }
    let active = true;
    setFailed(false);
    const path = '/seller/properties/' + id;
    Promise.all([
      backendApiClient.get<Summary>(path + '/approval-status'),
      backendApiClient.get<Event[]>(path + '/approval-history'),
    ]).then(([summary, history]) => {
      if (!active) return;
      if (summary.success && summary.data && history.success && history.data) {
        setDetails({ summary: summary.data, events: history.data });
      } else setFailed(true);
    });
    return () => { active = false; };
  }, [id, status, reviews, attempt]);

  if (failed) return <button className="underline" onClick={() => retry(n => n + 1)}>Could not load review details. Retry</button>;
  if (!details) return <p role="status">Loading approval history…</p>;
  const { summary, events } = details;
  return <div className="space-y-4">
    <div>Current status <ApprovalStatusBadge status={summary.status} /></div>
    {summary.status === 'REJECTED' && <p className="break-words rounded-lg bg-red-50 p-3 text-red-800">
      <strong>Rejection reason</strong><br />{summary.rejectionReason || 'No reason recorded.'}
    </p>}
    {summary.submittedAt && <p>Last submitted {new Date(summary.submittedAt).toLocaleString('en-IN')}</p>}
    {!events.length && <p>No approval events recorded yet.</p>}
    <ol className="space-y-4 border-l pl-4">
      {events.map(event => <li key={event.id} className="space-y-1">
        <strong>{event.status === 'PENDING_APPROVAL' ? 'Submitted for approval'
          : event.status === 'APPROVED' ? 'Approved' : 'Rejected'}</strong>
        <time className="block text-sm" dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString('en-IN')}</time>
        {event.reason && !(summary.status === 'REJECTED' && event === events[0]) &&
          <p className="break-words">{event.reason}</p>}
      </li>)}
    </ol>
  </div>;
}
