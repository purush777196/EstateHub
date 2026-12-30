import { useEffect, useState } from 'react';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import { labels } from './PropertyCreationForm';
import type { PropertyInput } from './propertyValidation';

export interface Change {
  field: keyof PropertyInput | 'negotiable';
  previous: string | number | string[] | boolean | null;
  updated: string | number | string[] | boolean;
}
interface Entry {
  id: string;
  createdAt: string;
  metadata: { changes: Change[] };
}

const demoHistory = new Map<string, Entry[]>();

export function recordDemoChanges(id: string, changes: Change[]) {
  const entry = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), metadata: { changes } };
  demoHistory.set(id, [entry, ...(demoHistory.get(id) ?? [])]);
}

function display(value: Change['previous']) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.join(', ') || 'None';
  return value === null || value === '' ? '—' : String(value);
}

export default function PropertyUpdateHistory({ id }: { id: string }) {
  const [entries, setEntries] = useState<Entry[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (ENV_CONFIG.useMockApi) {
      setEntries(demoHistory.get(id) ?? []);
      return;
    }
    let active = true;
    backendApiClient.get<Entry[]>('/seller/properties/' + id + '/history').then(result => {
      if (!active) return;
      if (result.success && result.data) setEntries(result.data);
      else setFailed(true);
    });
    return () => { active = false; };
  }, [id]);

  if (failed) return <p role="alert">Could not load property history. Reopen history to retry.</p>;
  if (!entries) return <p role="status">Loading history…</p>;
  if (!entries.length) return <p>No changes recorded yet.</p>;
  return <ol className="space-y-6">
    {entries.map(entry => <li key={entry.id}>
      <time className="font-semibold" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
      <table className="mt-2 w-full table-fixed text-left text-sm">
        <thead><tr><th>Field</th><th>Previous</th><th>Updated</th></tr></thead>
        <tbody>{entry.metadata.changes.map(change => <tr key={change.field} className="border-t align-top">
          <th className="py-2 pr-2">{change.field === 'negotiable' ? 'Negotiable' : labels[change.field]}</th>
          <td className="whitespace-pre-wrap break-words py-2 pr-2">{display(change.previous)}</td>
          <td className="whitespace-pre-wrap break-words py-2">{display(change.updated)}</td>
        </tr>)}</tbody>
      </table>
    </li>)}
  </ol>;
}
