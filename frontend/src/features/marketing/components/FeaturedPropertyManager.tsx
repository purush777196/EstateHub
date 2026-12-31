import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, RotateCcw, Search, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { FeaturedPropertyCard } from '@/features/marketing/components/FeaturedPropertyCard';
import { FeaturePropertyModal } from '@/features/marketing/components/FeaturePropertyModal';
import {
  featuredPropertyService,
  type FeaturedPropertyEntry,
  type FeaturedSlotStatus,
} from '@/features/marketing/services/featuredProperty.service';
import { usePropertyStore } from '@/store/propertyStore';

type StatusFilterValue = 'NON_EXPIRED' | 'ALL' | FeaturedSlotStatus;

export const FeaturedPropertyManager: React.FC = () => {
  const { properties } = usePropertyStore();
  const [entries, setEntries] = useState<FeaturedPropertyEntry[]>([]);
  const [summary, setSummary] = useState({
    activeCount: 0,
    scheduledCount: 0,
    expiredCount: 0,
    totalNonExpired: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('NON_EXPIRED');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FeaturedPropertyEntry | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<FeaturedPropertyEntry | null>(null);
  const [removing, setRemoving] = useState(false);

  const eligibleProperties = useMemo(
    () => properties.filter((p) => p.listingStatus === 'PUBLISHED'),
    [properties],
  );

  const loadFeaturedProperties = useCallback(async () => {
    setLoading(true);
    const res = await featuredPropertyService.listFeaturedProperties({
      includeExpired: statusFilter === 'ALL' || statusFilter === 'EXPIRED',
      status:
        statusFilter === 'ACTIVE' ||
        statusFilter === 'SCHEDULED' ||
        statusFilter === 'EXPIRED'
          ? statusFilter
          : undefined,
      search: searchQuery.trim() || undefined,
    });
    if (res.success && res.data) {
      setEntries(res.data.items);
      setSummary(res.data.summary);
    } else if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Unable to load featured properties');
    }
    setLoading(false);
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    void loadFeaturedProperties();
  }, [loadFeaturedProperties]);

  const handleConfirmRemove = async () => {
    if (!pendingRemoval) return;
    setRemoving(true);
    const res = await featuredPropertyService.removeFeaturedProperty(pendingRemoval.id);
    setRemoving(false);
    if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Failed to remove featured property');
      return;
    }
    toast.success(`Removed ${pendingRemoval.title} from featured listings.`);
    setPendingRemoval(null);
    void loadFeaturedProperties();
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Featured Properties Showcase
            </h3>
            <p className="text-xs text-slate-500">
              Schedule eligible published properties, set display priority, and manage active homepage placements.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">Active: {summary.activeCount}</Badge>
            <Badge variant="info">Scheduled: {summary.scheduledCount}</Badge>
            <Badge variant="danger">Expired: {summary.expiredCount}</Badge>
            <Button
              size="sm"
              onClick={() => {
                setEditingEntry(null);
                setModalOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add Featured Property
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search featured properties"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search featured properties by title, city, or locality..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter featured status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilterValue)}
            className="w-48"
          >
            <option value="NON_EXPIRED">Active &amp; Scheduled</option>
            <option value="ACTIVE">Active Only</option>
            <option value="SCHEDULED">Scheduled Only</option>
            <option value="EXPIRED">Expired Only</option>
            <option value="ALL">All Statuses</option>
          </Select>

          {(searchQuery || statusFilter !== 'NON_EXPIRED') && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('NON_EXPIRED');
              }}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      </Card>

      {loading ? (
        <Card className="p-6 text-center text-sm text-slate-500">
          Loading featured properties...
        </Card>
      ) : entries.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-8 text-center">
          <Sparkles className="h-8 w-8 text-amber-500" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No featured properties match the current filters
          </p>
          <p className="text-xs text-slate-500">
            Add an eligible published property or clear your search/status filters. Expired listings are excluded by default.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <FeaturedPropertyCard
              key={entry.id}
              entry={entry}
              onEdit={(item) => {
                setEditingEntry(item);
                setModalOpen(true);
              }}
              onRemove={(item) => setPendingRemoval(item)}
            />
          ))}
        </div>
      )}

      <FeaturePropertyModal
        open={modalOpen}
        editingEntry={editingEntry}
        eligibleProperties={eligibleProperties}
        onClose={() => {
          setModalOpen(false);
          setEditingEntry(null);
        }}
        onSaved={() => {
          void loadFeaturedProperties();
        }}
      />

      <Modal
        open={Boolean(pendingRemoval)}
        onClose={() => {
          if (!removing) setPendingRemoval(null);
        }}
        title="Remove Featured Property"
      >
        {pendingRemoval && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Remove <span className="font-semibold text-slate-900 dark:text-white">{pendingRemoval.title}</span> from the featured showcase schedule ({pendingRemoval.startDate} to {pendingRemoval.endDate})?
            </p>
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPendingRemoval(null)}
                disabled={removing}
              >
                Keep Featured
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => void handleConfirmRemove()}
                disabled={removing}
              >
                {removing ? 'Removing...' : 'Confirm Remove'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
