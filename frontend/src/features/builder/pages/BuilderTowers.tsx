import React, { useEffect, useState } from 'react';
import { Building2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Badge, Button, Card, Input } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

interface TowerItem {
  id: string;
  name: string;
  floors: number[];
}

export const BuilderTowers: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [towers, setTowers] = useState<TowerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [towerName, setTowerName] = useState('');
  const [floorInputs, setFloorInputs] = useState<Record<string, string>>({});

  const loadTowers = async () => {
    setLoading(true);
    try {
      const result = await backendApiClient.get<TowerItem[]>(`/builder/projects/${projectId}/towers`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load towers');
      }
      setTowers(result.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load towers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTowers();
  }, [projectId]);

  const handleAddTower = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!towerName.trim()) return;
    try {
      const result = await backendApiClient.post<TowerItem>(
        `/builder/projects/${projectId}/towers`,
        { name: towerName.trim(), floors: [] },
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not add tower');
      }
      setTowers((prev) => [result.data!, ...prev]);
      setTowerName('');
      toast.success('Tower added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add tower');
    }
  };

  const handleAddFloor = async (towerId: string) => {
    const val = floorInputs[towerId];
    if (val === undefined || val === '') return;
    try {
      const result = await backendApiClient.post<TowerItem>(
        `/builder/projects/${projectId}/towers/${towerId}/floors`,
        { floorNumber: Number(val) },
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not add floor');
      }
      setTowers((prev) => prev.map((t) => (t.id === towerId ? result.data! : t)));
      setFloorInputs((prev) => ({ ...prev, [towerId]: '' }));
      toast.success('Floor added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add floor');
    }
  };

  const handleDeleteFloor = async (towerId: string, floorNumber: number) => {
    try {
      const result = await backendApiClient.delete<TowerItem>(
        `/builder/projects/${projectId}/towers/${towerId}/floors/${floorNumber}`,
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not delete floor');
      }
      setTowers((prev) => prev.map((t) => (t.id === towerId ? result.data! : t)));
      toast.success('Floor removed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete floor');
    }
  };

  const handleDeleteTower = async (towerId: string) => {
    try {
      const result = await backendApiClient.delete(`/builder/projects/${projectId}/towers/${towerId}`);
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not delete tower');
      }
      setTowers((prev) => prev.filter((t) => t.id !== towerId));
      toast.success('Tower deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete tower');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Towers, Blocks & Floors" subtitle="Manage project towers/blocks and floor numbers." />

      <Card>
        <form onSubmit={(e) => void handleAddTower(e)} className="flex gap-3">
          <Input
            placeholder="Tower / Block Name (e.g., Tower A)"
            value={towerName}
            onChange={(e) => setTowerName(e.target.value)}
            required
          />
          <Button type="submit" variant="secondary">
            <Plus className="h-4 w-4" /> Add Tower
          </Button>
        </form>
      </Card>

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading towers…</p>
      ) : (
        <div className="space-y-4">
          {towers.map((tower) => (
            <Card key={tower.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-semibold text-slate-800">
                  <Building2 className="h-4 w-4" /> {tower.name}
                </h3>
                <Button size="sm" variant="outline" onClick={() => void handleDeleteTower(tower.id)}>
                  <Trash2 className="h-3.5 w-3.5" /> Delete Tower
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {tower.floors.length === 0 ? (
                  <span className="text-xs text-slate-400">No floors added</span>
                ) : (
                  tower.floors.map((floor) => (
                    <span key={floor} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs">
                      <Badge variant="default">Floor {floor}</Badge>
                      <button
                        type="button"
                        onClick={() => void handleDeleteFloor(tower.id, floor)}
                        className="text-slate-500 hover:text-red-600"
                        aria-label={`Delete floor ${floor}`}
                      >
                        ×
                      </button>
                    </span>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  type="number"
                  placeholder="Floor number"
                  value={floorInputs[tower.id] ?? ''}
                  onChange={(e) => setFloorInputs((prev) => ({ ...prev, [tower.id]: e.target.value }))}
                />
                <Button size="sm" variant="secondary" onClick={() => void handleAddFloor(tower.id)}>
                  <Plus className="h-3.5 w-3.5" /> Add Floor
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default BuilderTowers;
