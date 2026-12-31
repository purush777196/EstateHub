import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Pencil, Plus, RotateCcw, Search, Target, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { AudienceDistribution } from '@/features/marketing/components/AudienceDistribution';
import { AudienceSegmentForm } from '@/features/marketing/components/AudienceSegmentForm';
import {
  AUDIENCE_INTEREST_OPTIONS,
  audienceService,
  SEGMENT_PROPERTY_TYPES,
  type AudienceDistributionPayload,
  type AudienceInterestCategory,
  type AudienceSegment,
  type SegmentPropertyType,
} from '@/features/marketing/services/audience.service';
import { formatINR } from '@/utils';

const INTEREST_BADGE_MAP: Record<
  AudienceInterestCategory,
  { label: string; variant: 'success' | 'info' | 'gold' }
> = {
  BUYER: { label: 'Buyer', variant: 'success' },
  TENANT: { label: 'Tenant', variant: 'info' },
  BOTH: { label: 'Buyer & Tenant', variant: 'gold' },
};

export const AudienceManager: React.FC = () => {
  const [segments, setSegments] = useState<AudienceSegment[]>([]);
  const [totalMatchingAudience, setTotalMatchingAudience] = useState(0);
  const [distribution, setDistribution] = useState<AudienceDistributionPayload>({
    byInterest: [
      { category: 'BUYER', audienceCount: 0 },
      { category: 'TENANT', audienceCount: 0 },
      { category: 'BOTH', audienceCount: 0 },
    ],
    bySegment: [],
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [interestFilter, setInterestFilter] = useState<
    'ALL' | AudienceInterestCategory
  >('ALL');
  const [propertyTypeFilter, setPropertyTypeFilter] = useState<
    'ALL' | SegmentPropertyType
  >('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingSegment, setEditingSegment] = useState<AudienceSegment | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AudienceSegment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSegments = useCallback(async () => {
    setLoading(true);
    const res = await audienceService.listAudienceSegments({
      interestCategory: interestFilter !== 'ALL' ? interestFilter : undefined,
      propertyType: propertyTypeFilter !== 'ALL' ? propertyTypeFilter : undefined,
      search: searchQuery.trim() || undefined,
    });

    if (res.success && res.data) {
      setSegments(res.data.items);
      setTotalMatchingAudience(res.data.totalMatchingAudience);
      setDistribution(res.data.distribution);
    } else if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Unable to load audience segments');
    }
    setLoading(false);
  }, [interestFilter, propertyTypeFilter, searchQuery]);

  useEffect(() => {
    void loadSegments();
  }, [loadSegments]);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    const res = await audienceService.deleteAudienceSegment(pendingDelete.id);
    setDeleting(false);
    if (!res.success) {
      toast.error(res.error ?? res.message ?? 'Unable to delete audience segment');
      return;
    }
    toast.success(`Deleted audience segment "${pendingDelete.name}".`);
    setPendingDelete(null);
    void loadSegments();
  };

  const formatBudgetLabel = (min: number | null, max: number | null) => {
    if (min !== null && max !== null) {
      return `${formatINR(min)} – ${formatINR(max)}`;
    }
    if (min !== null) return `${formatINR(min)}+`;
    if (max !== null) return `Up to ${formatINR(max)}`;
    return 'All Budgets';
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Audience Segmentation
            </h3>
            <p className="text-xs text-slate-500">
              Group consented buyer and tenant preferences by location, property type, and budget range.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setEditingSegment(null);
              setFormOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Create Segment
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search audience segments"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search segments by name, city, or property type..."
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter interest category"
            value={interestFilter}
            onChange={(e) =>
              setInterestFilter(e.target.value as 'ALL' | AudienceInterestCategory)
            }
            className="w-44"
          >
            <option value="ALL">All Interests</option>
            {AUDIENCE_INTEREST_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter property type preference"
            value={propertyTypeFilter}
            onChange={(e) =>
              setPropertyTypeFilter(e.target.value as 'ALL' | SegmentPropertyType)
            }
            className="w-44"
          >
            <option value="ALL">All Property Types</option>
            {SEGMENT_PROPERTY_TYPES.map((pt) => (
              <option key={pt.value} value={pt.value}>
                {pt.label}
              </option>
            ))}
          </Select>

          {(searchQuery ||
            interestFilter !== 'ALL' ||
            propertyTypeFilter !== 'ALL') && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchQuery('');
                setInterestFilter('ALL');
                setPropertyTypeFilter('ALL');
              }}
            >
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      </Card>

      <AudienceDistribution
        segments={segments}
        distribution={distribution}
        totalMatchingAudience={totalMatchingAudience}
      />

      {loading ? (
        <Card className="p-6 text-center text-sm text-slate-500">
          Loading audience segments...
        </Card>
      ) : segments.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 p-8 text-center">
          <Users className="h-8 w-8 text-emerald-600" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No audience segments match the current filters
          </p>
          <p className="text-xs text-slate-500">
            Create an audience segment or reset your search/filter selections.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {segments.map((seg) => {
            const interestCfg = INTEREST_BADGE_MAP[seg.interestCategory];
            return (
              <Card
                key={seg.id}
                className="flex flex-col justify-between space-y-3 p-4"
                data-testid={`audience-segment-card-${seg.id}`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <Target className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
                    <Badge variant={interestCfg.variant}>
                      {interestCfg.label}
                    </Badge>
                  </div>

                  <h4 className="font-bold text-slate-900 dark:text-white">
                    {seg.name}
                  </h4>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {seg.description}
                  </p>

                  <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    <p className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {seg.preferredLocations.length > 0
                        ? seg.preferredLocations.join(', ')
                        : 'All Locations'}
                    </p>
                    <p>
                      Types:{' '}
                      {seg.preferredPropertyTypes.length > 0
                        ? seg.preferredPropertyTypes
                            .map((t) => t.replace(/_/g, ' '))
                            .join(', ')
                        : 'All Types'}
                    </p>
                    <p className="font-semibold text-[#059669]">
                      {formatBudgetLabel(seg.budgetMin, seg.budgetMax)} &bull; Reach{' '}
                      {seg.matchingAudienceCount.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingSegment(seg);
                      setFormOpen(true);
                    }}
                    aria-label={`Edit segment ${seg.name}`}
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setPendingDelete(seg)}
                    aria-label={`Delete segment ${seg.name}`}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AudienceSegmentForm
        open={formOpen}
        editingSegment={editingSegment}
        onClose={() => {
          setFormOpen(false);
          setEditingSegment(null);
        }}
        onSaved={() => {
          void loadSegments();
        }}
      />

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => {
          if (!deleting) setPendingDelete(null);
        }}
        title="Delete Audience Segment"
      >
        {pendingDelete && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Delete segment <span className="font-semibold text-slate-900 dark:text-white">{pendingDelete.name}</span>?
            </p>
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
              >
                Cancel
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
