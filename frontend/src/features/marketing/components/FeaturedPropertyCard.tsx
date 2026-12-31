import React from 'react';
import { ArrowUpDown, Calendar, MapPin, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type {
  FeaturedPropertyEntry,
  FeaturedSlotStatus,
} from '@/features/marketing/services/featuredProperty.service';
import { formatINR } from '@/utils';

const STATUS_BADGE_MAP: Record<
  FeaturedSlotStatus,
  { label: string; variant: 'success' | 'info' | 'danger' }
> = {
  ACTIVE: { label: 'Active', variant: 'success' },
  SCHEDULED: { label: 'Scheduled', variant: 'info' },
  EXPIRED: { label: 'Expired', variant: 'danger' },
};

export interface FeaturedPropertyCardProps {
  entry: FeaturedPropertyEntry;
  onEdit: (entry: FeaturedPropertyEntry) => void;
  onRemove: (entry: FeaturedPropertyEntry) => void;
}

export const FeaturedPropertyCard: React.FC<FeaturedPropertyCardProps> = ({
  entry,
  onEdit,
  onRemove,
}) => {
  const statusBadge = STATUS_BADGE_MAP[entry.status];

  return (
    <Card
      className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
      data-testid={`featured-property-card-${entry.propertyId}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="h-20 w-full shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800 sm:w-28">
          {entry.imageUrl ? (
            <img
              src={entry.imageUrl}
              alt={entry.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-400">
              <Sparkles className="h-5 w-5" />
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {entry.title}
            </h4>
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
            <Badge variant="gold">
              <ArrowUpDown className="mr-1 h-3 w-3" /> Priority #{entry.priority}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {entry.locality}, {entry.city}
            </span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {formatINR(entry.price)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {entry.startDate} to {entry.endDate}
            </span>
          </div>

          {entry.note && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{entry.note}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => onEdit(entry)}
          aria-label={`Edit featured schedule for ${entry.title}`}
        >
          <Pencil className="mr-1.5 h-3.5 w-3.5" />
          Edit
        </Button>
        <Button
          size="sm"
          variant="danger"
          onClick={() => onRemove(entry)}
          aria-label={`Remove featured listing ${entry.title}`}
        >
          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
          Remove
        </Button>
      </div>
    </Card>
  );
};
