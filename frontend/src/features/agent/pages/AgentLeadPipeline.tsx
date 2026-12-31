import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Badge, Button, Card, Select } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

type LeadStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'NEGOTIATION' | 'CONVERTED';

interface PipelineLead {
  id: string;
  name: string;
  phone: string;
  email: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  stage: LeadStage;
}

const STAGES: { key: LeadStage; label: string }[] = [
  { key: 'NEW', label: 'New' },
  { key: 'CONTACTED', label: 'Contacted' },
  { key: 'QUALIFIED', label: 'Qualified' },
  { key: 'NEGOTIATION', label: 'Negotiation' },
  { key: 'CONVERTED', label: 'Converted' },
];

export const AgentLeadPipeline: React.FC = () => {
  const [leads, setLeads] = useState<PipelineLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLeads = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<PipelineLead[]>('/agent/leads');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load pipeline');
      }
      setLeads(result.data.map((l) => ({ ...l, stage: l.stage ?? 'NEW' })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load pipeline');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLeads();
  }, []);

  const moveLead = async (id: string, stage: LeadStage) => {
    try {
      const result = await backendApiClient.patch<PipelineLead>(`/agent/leads/${id}/stage`, { stage });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not update stage');
      }
      setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, stage } : l)));
      toast.success(`Lead moved to ${stage}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update stage');
    }
  };

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading lead pipeline…</p>;
  }

  if (error) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error}</p>
        <Button variant="outline" onClick={() => void loadLeads()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lead Pipeline Kanban"
        subtitle="Move your leads across pipeline stages from New to Converted."
      />
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
        {STAGES.map(({ key, label }) => {
          const columnLeads = leads.filter((l) => l.stage === key);
          return (
            <div key={key} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">{label}</h3>
                <Badge variant="default">{columnLeads.length}</Badge>
              </div>
              {columnLeads.length === 0 ? (
                <p className="text-xs text-slate-400">No leads</p>
              ) : (
                columnLeads.map((lead) => (
                  <Card key={lead.id} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{lead.name}</p>
                      <Badge variant={lead.priority === 'HIGH' ? 'danger' : 'default'}>{lead.priority}</Badge>
                    </div>
                    <p className="text-xs text-slate-500">{lead.phone}</p>
                    <Select
                      value={lead.stage}
                      onChange={(e) => void moveLead(lead.id, e.target.value as LeadStage)}
                    >
                      {STAGES.map((s) => (
                        <option key={s.key} value={s.key}>{s.label}</option>
                      ))}
                    </Select>
                  </Card>
                ))
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AgentLeadPipeline;
