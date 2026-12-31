import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Megaphone, Pencil, Plus, Power, RotateCcw, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { AdvertisementForm } from '@/features/marketing/components/AdvertisementForm';
import { BannerPreview } from '@/features/marketing/components/BannerPreview';
import {
  advertisementService,
  BANNER_PLACEMENTS,
  type AdvertisementItem,
  type AdvertisementStatus,
  type BannerPlacement,
} from '@/features/marketing/services/advertisement.service';
import { usePropertyStore } from '@/store/propertyStore';

type AdStatusFilter = 'NON_EXPIRED' | 'ALL' | AdvertisementStatus;

const STATUS_BADGE_MAP: Record<
  AdvertisementStatus,
  { label: string; variant: 'success' | 'info' | 'warning' | 'danger' }
> = {
  ACTIVE: { label: 'Active', variant: 'success' },
  SCHEDULED: { label: 'Scheduled', variant: 'info' },
  INACTIVE: { label: 'Inactive', variant: 'warning' },
  EXPIRED: { label: 'Expired', variant: 'danger' },
};

export const AdvertisementManager: React.FC = () => {
  const { properties } = usePropertyStore();
  const [ads, setAds] = useState<AdvertisementItem[]>([]);
  const [summary, setSummary] = useState({
    activeCount: 0,
    scheduledCount: 0,
    inactiveCount: 0,
    expiredCount: 0,
    totalNonExpired: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AdStatusFilter>('NON_EXPIRED');
  const [placementFilter, setPlacementFilter] = useState<'ALL' | BannerPlacement>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdvertisementItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AdvertisementItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const eligibleProperties = useMemo(
    () => properties.filter((p) => p.listingStatus === 'PUBLISHED'),
    [properties],
  );

  const loadAdvertisements = useCallback(async () => {
    setLoading(true);
    const res = await advertisementService.listAdvertisements({
      includeExpired: statusFilter === 'ALL' || statusFilter === 'EXPIRED',
      status:
        statusFilter === 'ACTIVE' ||
        statusFilter === 'SCHEDULED' ||
        statusFilter === 'INACTIVE' ||
        statusFilter === 'EXPIRED'
          ? statusFilter
          : undefined,
      placement: placementFilter !== 'ALL' ? placementFilter : undefined,
      search: searchQuery.trim() || undefined,
    });

    if (res.success && res.data) {
      setAds(res.data.items);
      setSummary(res.data.summary);
    } else if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Unable to load advertisements');
    }
    setLoading(false);
  }, [statusFilter, placementFilter, searchQuery]);

  useEffect(() => {
    void loadAdvertisements();
  }, [loadAdvertisements]);

  const handleToggleStatus = async (ad: AdvertisementItem) => {
    const nextActive = !ad.isActive;
    setTogglingId(ad.id);
    const res = await advertisementService.updateAdvertisement(ad.id, {
      isActive: nextActive,
    });
    setTogglingId(null);

    if (!res.success || !res.data) {
      toast.error(res.error ?? res.message ?? 'Unable to update advertisement status');
      return;
    }

    toast.success(`Advertisement "${ad.title}" ${nextActive ? 'activated' : 'deactivated'}.`);
    void loadAdvertisements();
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    const res = await advertisementService.deleteAdvertisement(pendingDelete.id);
    setDeleting(false);

    if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Failed to remove advertisement');
      return;
    }

    toast.success(`Removed advertisement "${pendingDelete.title}".`);
    setPendingDelete(null);
    void loadAdvertisements();
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Advertisement &amp; Banner Manager
            </h3>
            <p className="text-xs text-slate-500">
              Upload verified banners, configure marketplace placements, and manage active schedules.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">Active: {summary.activeCount}</Badge>
            <Badge variant="info">Scheduled: {summary.scheduledCount}</Badge>
            <Badge variant="warning">Inactive: {summary.inactiveCount}</Badge>
            <Badge variant="danger">Expired: {summary.expiredCount}</Badge>
            <Button
              size="sm"
              onClick={() => {
                setEditingAd(null);
                setFormOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Advertisement
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search advertisements"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ads by title, property, or city..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter advertisement placement"
            value={placementFilter}
            onChange={(e) => setPlacementFilter(e.target.value as 'ALL' | BannerPlacement)}
            className="w-48"
          >
            <option value="ALL">All Placements</option>
            {BANNER_PLACEMENTS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter advertisement status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as AdStatusFilter)}
            className="w-52"
          >
            <option value="NON_EXPIRED">Active, Scheduled &amp; Inactive</option>
            <option value="ACTIVE">Active Only</option>
            <option value="SCHEDULED">Scheduled Only</option>
            <option value="INACTIVE">Inactive Only</option>
            <option value="EXPIRED">Expired Only</option>
            <option value="ALL">All Statuses</option>
          </Select>

          {(searchQuery || statusFilter !== 'NON_EXPIRED' || placementFilter !== 'ALL') && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('NON_EXPIRED');
                setPlacementFilter('ALL');
              }}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      </Card>

      {loading ? (
        <Card className="p-6 text-center text-sm text-slate-500">
          Loading advertisements...
        </Card>
      ) : ads.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-8 text-center">
          <Megaphone className="h-8 w-8 text-emerald-600" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No advertisements match the current filters
          </p>
          <p className="text-xs text-slate-500">
            Create an advertisement banner or adjust your search/status filters. Expired ads are excluded automatically.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {ads.map((ad) => {
            const statusCfg = STATUS_BADGE_MAP[ad.status];
            return (
              <Card
                key={ad.id}
                className="space-y-3 p-4"
                data-testid={`advertisement-card-${ad.id}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusCfg.variant}>{statusCfg.label}</Badge>
                    <span className="text-xs text-slate-500">
                      File: {ad.bannerFileName}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingAd(ad);
                        setFormOpen(true);
                      }}
                      aria-label={`Edit advertisement ${ad.title}`}
                    >
                      <Pencil className="mr-1.5 h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant={ad.isActive ? 'secondary' : 'primary'}
                      disabled={togglingId === ad.id || ad.status === 'EXPIRED'}
                      onClick={() => void handleToggleStatus(ad)}
                      aria-label={`${ad.isActive ? 'Deactivate' : 'Activate'} advertisement ${ad.title}`}
                    >
                      <Power className="mr-1.5 h-3.5 w-3.5" />
                      {ad.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setPendingDelete(ad)}
                      aria-label={`Delete advertisement ${ad.title}`}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>

                <BannerPreview
                  title={ad.title}
                  description={ad.description}
                  placement={ad.placement}
                  imageUrl={ad.bannerImageUrl}
                  propertyTitle={ad.propertyTitle}
                  propertyCity={ad.propertyCity}
                  propertyPrice={ad.propertyPrice}
                  startDate={ad.startDate}
                  endDate={ad.endDate}
                />
              </Card>
            );
          })}
        </div>
      )}

      <AdvertisementForm
        open={formOpen}
        editingAd={editingAd}
        eligibleProperties={eligibleProperties}
        onClose={() => {
          setFormOpen(false);
          setEditingAd(null);
        }}
        onSaved={() => {
          void loadAdvertisements();
        }}
      />

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => {
          if (!deleting) setPendingDelete(null);
        }}
        title="Delete Advertisement"
      >
        {pendingDelete && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Delete <span className="font-semibold text-slate-900 dark:text-white">{pendingDelete.title}</span>? This banner will no longer appear in public placements.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
              >
                Keep Banner
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
