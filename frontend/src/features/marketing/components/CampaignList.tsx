import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  IndianRupee,
  Megaphone,
  Pencil,
  RotateCcw,
  Search,
} from 'lucide-react';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import { CampaignStatusActions } from '@/features/marketing/components/CampaignStatusActions';
import { calculateBudgetMetrics } from '@/features/marketing/utils/budgetUtils';
import type { MarketingCampaign } from '@/types';
import { formatINR } from '@/utils';

const STATUS_BADGE_CONFIG: Record<
  MarketingCampaign['status'],
  { label: string; variant: 'default' | 'success' | 'warning' | 'info' }
> = {
  DRAFT: { label: 'Draft', variant: 'info' },
  ACTIVE: { label: 'Active', variant: 'success' },
  PAUSED: { label: 'Paused', variant: 'warning' },
  COMPLETED: { label: 'Completed', variant: 'default' },
  ARCHIVED: { label: 'Archived', variant: 'default' },
};

export interface CampaignListProps {
  campaigns: MarketingCampaign[];
  loading?: boolean;
  onEditCampaign?: (campaign: MarketingCampaign) => void;
  onManageBudget?: (campaign: MarketingCampaign) => void;
  onStatusUpdated?: (campaign: MarketingCampaign) => void;
  onToggleStatus?: (campaign: MarketingCampaign) => void;
}

export const CampaignList: React.FC<CampaignListProps> = ({
  campaigns,
  loading = false,
  onEditCampaign,
  onManageBudget,
  onStatusUpdated,
  onToggleStatus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.targetCity.toLowerCase().includes(q) ||
        (c.targetAudience ?? '').toLowerCase().includes(q)
      );
    });
  }, [campaigns, searchQuery, statusFilter]);

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
  };

  return (
    <section className="space-y-4" aria-label="Marketing Campaigns List">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Showing {filtered.length} of {campaigns.length} campaigns
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search campaigns"
              placeholder="Search name, city, audience..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter campaigns by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-40"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="COMPLETED">Completed</option>
          </Select>

          {(searchQuery || statusFilter !== 'ALL') && (
            <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          Loading marketing campaigns...
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="space-y-3 p-8 text-center">
          <Megaphone className="mx-auto h-8 w-8 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No marketing campaigns found.
          </p>
          <p className="text-xs text-slate-500">
            Create a new campaign draft or clear your search/status filters.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const badge = STATUS_BADGE_CONFIG[c.status];
            const budgetMetrics = calculateBudgetMetrics(c.budget, c.spent);
            return (
              <Card
                key={c.id}
                className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
              >
                <div className="flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      {c.name}
                    </h4>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                    <Badge variant="default">
                      {c.objective.replace(/_/g, ' ')}
                    </Badge>
                    {budgetMetrics.isNearLimit && (
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" />
                        {budgetMetrics.utilizationPercent}% Budget Used
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {c.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                    <span>
                      Audience: <strong>{c.targetAudience || `${c.targetCity} Buyers`}</strong>
                    </span>
                    <span>City: {c.targetCity}</span>
                    <span>
                      Budget: <strong className="text-[#059669]">{formatINR(c.budget)}</strong>{' '}
                      (Spent: {formatINR(budgetMetrics.spent)} • Left:{' '}
                      {formatINR(budgetMetrics.remainingBudget)})
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {c.startDate} &rarr; {c.endDate}
                    </span>
                  </div>
                  <div className="h-1.5 max-w-xs overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full ${
                        budgetMetrics.isNearLimit ? 'bg-amber-500' : 'bg-[#059669]'
                      }`}
                      style={{ width: `${budgetMetrics.clampedPercent}%` }}
                    />
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {onManageBudget &&
                    c.status !== 'COMPLETED' &&
                    c.status !== 'ARCHIVED' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onManageBudget(c)}
                      >
                        <IndianRupee className="h-3.5 w-3.5" /> Manage Budget
                      </Button>
                    )}

                  {onEditCampaign &&
                    c.status !== 'COMPLETED' &&
                    c.status !== 'ARCHIVED' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onEditCampaign(c)}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit Campaign
                      </Button>
                    )}

                  {onStatusUpdated ? (
                    <CampaignStatusActions
                      campaign={c}
                      onStatusUpdated={onStatusUpdated}
                    />
                  ) : (
                    onToggleStatus &&
                    (c.status === 'ACTIVE' ||
                      c.status === 'PAUSED' ||
                      c.status === 'DRAFT') && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onToggleStatus(c)}
                      >
                        {c.status === 'ACTIVE' ? 'Pause' : 'Activate'}
                      </Button>
                    )
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
};
