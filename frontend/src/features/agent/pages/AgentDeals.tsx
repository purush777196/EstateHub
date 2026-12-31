import React, { useEffect, useState } from 'react';
import { History, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

type DealStage = 'PROPOSED' | 'NEGOTIATION' | 'ACCEPTED' | 'CLOSED';

interface AgentDeal {
  id: string;
  clientName: string;
  propertyTitle: string;
  proposedPrice: number;
  stage: DealStage;
  note: string;
}

interface DealHistoryItem {
  id: string;
  action: string;
  proposedPrice: number;
  stage: DealStage;
  note: string;
  createdAt: string;
}

export const AgentDeals: React.FC = () => {
  const [deals, setDeals] = useState<AgentDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [clientName, setClientName] = useState('');
  const [propertyTitle, setPropertyTitle] = useState('');
  const [proposedPrice, setProposedPrice] = useState('');
  const [note, setNote] = useState('');

  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<DealHistoryItem[]>([]);

  const loadDeals = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<AgentDeal[]>('/agent/deals');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load deals');
      }
      setDeals(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDeals();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await backendApiClient.post<AgentDeal>('/agent/deals', {
        clientName: clientName.trim(),
        propertyTitle: propertyTitle.trim(),
        proposedPrice: Number(proposedPrice),
        stage: 'PROPOSED',
        note: note.trim(),
      });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not create deal');
      }
      setDeals((prev) => [result.data!, ...prev]);
      toast.success('Deal added.');
      setClientName('');
      setPropertyTitle('');
      setProposedPrice('');
      setNote('');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create deal');
    }
  };

  const updateStage = async (id: string, stage: DealStage) => {
    try {
      const result = await backendApiClient.patch<AgentDeal>(`/agent/deals/${id}`, { stage });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not update stage');
      }
      setDeals((prev) => prev.map((d) => (d.id === id ? result.data! : d)));
      toast.success(`Deal moved to ${stage}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update stage');
    }
  };

  const viewHistory = async (id: string) => {
    try {
      const result = await backendApiClient.get<DealHistoryItem[]>(`/agent/deals/${id}/history`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not load deal history');
      }
      setHistory(result.data);
      setHistoryOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load deal history');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deal Management & Negotiation History"
        subtitle="Track deal stages, proposed prices, and negotiation updates."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Deal
          </Button>
        }
      />

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading deals…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadDeals()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={deals as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'clientName', header: 'Client', sortable: true },
            { key: 'propertyTitle', header: 'Property', sortable: true },
            { key: 'proposedPrice', header: 'Proposed Price', render: (r) => formatINR(Number(r.proposedPrice)) },
            { key: 'stage', header: 'Status', render: (r) => <StatusBadge status={String(r.stage)} /> },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => {
                const deal = r as unknown as AgentDeal;
                return (
                  <div className="flex items-center gap-2">
                    <Select
                      value={deal.stage}
                      onChange={(e) => void updateStage(deal.id, e.target.value as DealStage)}
                    >
                      <option value="PROPOSED">Proposed</option>
                      <option value="NEGOTIATION">Negotiation</option>
                      <option value="ACCEPTED">Accepted</option>
                      <option value="CLOSED">Closed</option>
                    </Select>
                    <Button size="sm" variant="outline" onClick={() => void viewHistory(deal.id)}>
                      <History className="h-4 w-4" /> History
                    </Button>
                  </div>
                );
              },
            },
          ]}
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add New Deal">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
          <Input placeholder="Client Name *" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
          <Input placeholder="Property Name *" value={propertyTitle} onChange={(e) => setPropertyTitle(e.target.value)} required />
          <Input type="number" placeholder="Proposed Price (INR) *" value={proposedPrice} onChange={(e) => setProposedPrice(e.target.value)} required />
          <Input placeholder="Negotiation Note" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button type="submit" variant="secondary" className="w-full">Save Deal</Button>
        </form>
      </Modal>

      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="Deal Negotiation History">
        <DataTable
          data={history as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'stage', header: 'Stage' },
            { key: 'proposedPrice', header: 'Price', render: (r) => formatINR(Number(r.proposedPrice)) },
            { key: 'note', header: 'Note' },
            { key: 'createdAt', header: 'Date', render: (r) => new Date(String(r.createdAt)).toLocaleDateString() },
          ]}
        />
      </Modal>
    </div>
  );
};

export default AgentDeals;
