import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

type UnitStatus = 'AVAILABLE' | 'RESERVED' | 'SOLD';

interface BuilderUnit {
  id: string;
  unitNumber: string;
  towerName: string;
  floorNumber: number;
  unitType: string;
  areaSqFt: number;
  price: number;
  status: UnitStatus;
}

export const BuilderUnits: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [units, setUnits] = useState<BuilderUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [unitNumber, setUnitNumber] = useState('');
  const [towerName, setTowerName] = useState('Tower A');
  const [floorNumber, setFloorNumber] = useState('1');
  const [unitType, setUnitType] = useState('2BHK');
  const [areaSqFt, setAreaSqFt] = useState('1250');
  const [price, setPrice] = useState('8500000');

  const loadUnits = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<BuilderUnit[]>(`/builder/projects/${projectId}/units`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load units');
      }
      setUnits(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load units');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUnits();
  }, [projectId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await backendApiClient.post<BuilderUnit>(
        `/builder/projects/${projectId}/units`,
        {
          unitNumber: unitNumber.trim(),
          towerName: towerName.trim(),
          floorNumber: Number(floorNumber),
          unitType: unitType.trim(),
          areaSqFt: Number(areaSqFt),
          price: Number(price),
          status: 'AVAILABLE',
        },
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not add unit');
      }
      setUnits((prev) => [result.data!, ...prev]);
      toast.success('Apartment unit added.');
      setUnitNumber('');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add unit');
    }
  };

  const updateStatus = async (unitId: string, status: UnitStatus) => {
    try {
      const result = await backendApiClient.patch<BuilderUnit>(
        `/builder/projects/${projectId}/units/${unitId}`,
        { status },
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not update unit');
      }
      setUnits((prev) => prev.map((u) => (u.id === unitId ? result.data! : u)));
      toast.success(`Unit marked ${status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update unit');
    }
  };

  const handleDelete = async (unitId: string) => {
    try {
      const result = await backendApiClient.delete(`/builder/projects/${projectId}/units/${unitId}`);
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not delete unit');
      }
      setUnits((prev) => prev.filter((u) => u.id !== unitId));
      toast.success('Unit deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete unit');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Apartment Unit Inventory"
        subtitle="Manage units, availability status, areas, and pricing."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Unit
          </Button>
        }
      />

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading unit inventory…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadUnits()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={units as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'unitNumber', header: 'Unit #', sortable: true },
            { key: 'towerName', header: 'Tower' },
            { key: 'floorNumber', header: 'Floor' },
            { key: 'unitType', header: 'Type' },
            { key: 'areaSqFt', header: 'Area (sq ft)' },
            { key: 'price', header: 'Price', render: (r) => formatINR(Number(r.price)) },
            {
              key: 'status',
              header: 'Availability',
              render: (r) => (
                <Badge variant={r.status === 'AVAILABLE' ? 'success' : r.status === 'RESERVED' ? 'warning' : 'default'}>
                  {String(r.status)}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => {
                const unit = r as unknown as BuilderUnit;
                return (
                  <div className="flex items-center gap-2">
                    <Select
                      value={unit.status}
                      onChange={(e) => void updateStatus(unit.id, e.target.value as UnitStatus)}
                    >
                      <option value="AVAILABLE">Available</option>
                      <option value="RESERVED">Reserved</option>
                      <option value="SOLD">Sold</option>
                    </Select>
                    <Button size="sm" variant="outline" onClick={() => void handleDelete(unit.id)}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                );
              },
            },
          ]}
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Apartment Unit">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
          <Input placeholder="Unit Number (e.g., A-101) *" value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} required />
          <Input placeholder="Tower Name *" value={towerName} onChange={(e) => setTowerName(e.target.value)} required />
          <Input type="number" placeholder="Floor Number *" value={floorNumber} onChange={(e) => setFloorNumber(e.target.value)} required />
          <Input placeholder="Type (e.g., 2BHK, 3BHK) *" value={unitType} onChange={(e) => setUnitType(e.target.value)} required />
          <Input type="number" placeholder="Area (sq ft) *" value={areaSqFt} onChange={(e) => setAreaSqFt(e.target.value)} required />
          <Input type="number" placeholder="Price (INR) *" value={price} onChange={(e) => setPrice(e.target.value)} required />
          <Button type="submit" variant="secondary" className="w-full">Save Unit</Button>
        </form>
      </Modal>
    </div>
  );
};

export default BuilderUnits;
