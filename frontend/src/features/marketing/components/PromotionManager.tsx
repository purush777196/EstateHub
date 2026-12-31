import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Pencil, Plus, Power, RotateCcw, Search, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import { DiscountPreview } from '@/features/marketing/components/DiscountPreview';
import { PromotionForm } from '@/features/marketing/components/PromotionForm';
import {
  promotionService,
  type PromotionalOffer,
  type PromotionStatus,
} from '@/features/marketing/services/promotion.service';
import { usePropertyStore } from '@/store/propertyStore';

type PromotionFilterValue = 'NON_EXPIRED' | 'ALL' | PromotionStatus;

const STATUS_BADGE_MAP: Record<
  PromotionStatus,
  { label: string; variant: 'success' | 'info' | 'danger' | 'warning' }
> = {
  ACTIVE: { label: 'Active', variant: 'success' },
  SCHEDULED: { label: 'Scheduled', variant: 'info' },
  INACTIVE: { label: 'Inactive', variant: 'warning' },
  EXPIRED: { label: 'Expired', variant: 'danger' },
};

export const PromotionManager: React.FC = () => {
  const { properties } = usePropertyStore();
  const [promotions, setPromotions] = useState<PromotionalOffer[]>([]);
  const [summary, setSummary] = useState({
    activeCount: 0,
    scheduledCount: 0,
    inactiveCount: 0,
    expiredCount: 0,
    totalNonExpired: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<PromotionFilterValue>('NON_EXPIRED');
  const [formOpen, setFormOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<PromotionalOffer | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const eligibleProperties = useMemo(
    () => properties.filter((p) => p.listingStatus === 'PUBLISHED'),
    [properties],
  );

  const minPublishedPrice = useMemo(() => {
    if (eligibleProperties.length === 0) return 5000000;
    return Math.min(...eligibleProperties.map((p) => p.price));
  }, [eligibleProperties]);

  const loadPromotions = useCallback(async () => {
    setLoading(true);
    const res = await promotionService.listPromotions({
      includeExpired: statusFilter === 'ALL' || statusFilter === 'EXPIRED',
      status:
        statusFilter === 'ACTIVE' ||
        statusFilter === 'SCHEDULED' ||
        statusFilter === 'INACTIVE' ||
        statusFilter === 'EXPIRED'
          ? statusFilter
          : undefined,
      search: searchQuery.trim() || undefined,
    });

    if (res.success && res.data) {
      setPromotions(res.data.items);
      setSummary(res.data.summary);
    } else if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Unable to load promotional offers');
    }
    setLoading(false);
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    void loadPromotions();
  }, [loadPromotions]);

  const handleToggleStatus = async (offer: PromotionalOffer) => {
    const nextActive = !offer.isActive;
    setTogglingId(offer.id);
    const res = await promotionService.togglePromotionStatus(offer.id, nextActive);
    setTogglingId(null);

    if (!res.success || !res.data) {
      toast.error(res.error ?? res.message ?? 'Unable to update promotion status');
      return;
    }

    toast.success(
      `Promotion "${offer.title}" ${nextActive ? 'activated' : 'deactivated'}.`,
    );
    void loadPromotions();
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Promotional Offer Management
            </h3>
            <p className="text-xs text-slate-500">
              Create targeted percentage or fixed-INR discounts, preview savings, and manage active promotion windows.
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
                setEditingOffer(null);
                setFormOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Promotion
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search promotions"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search promotions by title, code, or property..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter promotion status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PromotionFilterValue)}
            className="w-52"
          >
            <option value="NON_EXPIRED">Active, Scheduled &amp; Inactive</option>
            <option value="ACTIVE">Active Only</option>
            <option value="SCHEDULED">Scheduled Only</option>
            <option value="INACTIVE">Inactive Only</option>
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
          Loading promotional offers...
        </Card>
      ) : promotions.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-8 text-center">
          <Tag className="h-8 w-8 text-emerald-600" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No promotional offers match the current filters
          </p>
          <p className="text-xs text-slate-500">
            Create a new promotional offer or adjust your filters. Expired offers are excluded automatically by default.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {promotions.map((offer) => {
            const statusCfg = STATUS_BADGE_MAP[offer.status];
            const sampleBase =
              offer.eligibleProperties.length > 0
                ? Math.min(...offer.eligibleProperties.map((p) => p.price))
                : minPublishedPrice;

            return (
              <Card
                key={offer.id}
                className="flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center"
                data-testid={`promotion-card-${offer.id}`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {offer.title}
                    </h4>
                    <Badge variant={statusCfg.variant}>{statusCfg.label}</Badge>
                    <Badge variant="gold">{offer.promoCode}</Badge>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {offer.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {offer.startDate} to {offer.endDate}
                    </span>
                    <span>
                      Eligibility:{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {offer.eligibilityScope === 'ALL_PUBLISHED'
                          ? 'All Published Properties'
                          : `${offer.eligibleProperties.length} Selected Propert${
                              offer.eligibleProperties.length === 1 ? 'y' : 'ies'
                            }`}
                      </strong>
                    </span>
                  </div>

                  <DiscountPreview
                    baseAmount={sampleBase}
                    discountType={offer.discountType}
                    discountValue={offer.discountValue}
                    compact
                  />
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingOffer(offer);
                      setFormOpen(true);
                    }}
                    aria-label={`Edit promotion ${offer.title}`}
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant={offer.isActive ? 'secondary' : 'primary'}
                    disabled={togglingId === offer.id || offer.status === 'EXPIRED'}
                    onClick={() => void handleToggleStatus(offer)}
                    aria-label={`${offer.isActive ? 'Deactivate' : 'Activate'} promotion ${offer.title}`}
                  >
                    <Power className="mr-1.5 h-3.5 w-3.5" />
                    {offer.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <PromotionForm
        open={formOpen}
        editingOffer={editingOffer}
        eligibleProperties={eligibleProperties}
        onClose={() => {
          setFormOpen(false);
          setEditingOffer(null);
        }}
        onSaved={() => {
          void loadPromotions();
        }}
      />
    </div>
  );
};
