import React, { useMemo, useState } from 'react';
import { Calendar, Image as ImageIcon, RotateCcw, Search, Wrench } from 'lucide-react';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import type { MaintenanceRequest, MaintenanceStatus } from '@/types';

const STATUS_BADGE_MAP: Record<
  MaintenanceStatus,
  { label: string; variant: 'info' | 'warning' | 'default' | 'success' }
> = {
  OPEN: { label: 'Open', variant: 'info' },
  ASSIGNED: { label: 'Assigned', variant: 'warning' },
  IN_PROGRESS: { label: 'In Progress', variant: 'warning' },
  RESOLVED: { label: 'Resolved', variant: 'success' },
};

const PRIORITY_BADGE_MAP: Record<
  MaintenanceRequest['priority'],
  { label: string; variant: 'default' | 'warning' | 'danger' }
> = {
  LOW: { label: 'Low', variant: 'default' },
  MEDIUM: { label: 'Medium', variant: 'default' },
  HIGH: { label: 'High', variant: 'warning' },
  URGENT: { label: 'Urgent', variant: 'danger' },
};

export interface MaintenanceHistoryProps {
  requests: MaintenanceRequest[];
  loading?: boolean;
}

export const MaintenanceHistory: React.FC<MaintenanceHistoryProps> = ({
  requests,
  loading = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MaintenanceStatus>('ALL');
  const [previewAttachment, setPreviewAttachment] = useState<{
    title: string;
    url: string;
  } | null>(null);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter !== 'ALL' && req.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        req.title.toLowerCase().includes(q) ||
        req.description.toLowerCase().includes(q) ||
        req.propertyTitle.toLowerCase().includes(q) ||
        (req.assignedVendor ?? '').toLowerCase().includes(q)
      );
    });
  }, [requests, searchQuery, statusFilter]);

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
  };

  return (
    <section className="space-y-4" aria-label="Maintenance Request History">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Maintenance Request History ({filteredRequests.length})
          </h3>
          <p className="text-xs text-slate-500">
            Track open, assigned, in-progress, and resolved maintenance tickets for your active rentals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search maintenance requests"
              placeholder="Search title, property, vendor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter maintenance by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | MaintenanceStatus)
            }
            className="w-full sm:w-44"
          >
            <option value="ALL">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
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
          Loading maintenance history...
        </Card>
      ) : filteredRequests.length === 0 ? (
        <Card className="space-y-3 p-8 text-center">
          <Wrench className="mx-auto h-8 w-8 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No maintenance requests found.
          </p>
          <p className="text-xs text-slate-500">
            Raise a maintenance request above or adjust your search and status filters.
          </p>
          {(searchQuery || statusFilter !== 'ALL') && (
            <div>
              <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
                Clear Filters
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((req) => {
            const statusCfg = STATUS_BADGE_MAP[req.status];
            const priorityCfg = PRIORITY_BADGE_MAP[req.priority];
            return (
              <Card
                key={req.id}
                className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      {req.title}
                    </h4>
                    <Badge variant={statusCfg.variant}>{statusCfg.label}</Badge>
                    <Badge variant={priorityCfg.variant}>{priorityCfg.label}</Badge>
                    <Badge variant="default">
                      {req.category.replace(/_/g, ' ')}
                    </Badge>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {req.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                    <span>{req.propertyTitle}</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {req.createdAt.slice(0, 10)}
                    </span>
                    <span>
                      Vendor: <strong>{req.assignedVendor || 'Pending assignment'}</strong>
                    </span>
                  </div>
                </div>

                {req.attachmentUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setPreviewAttachment({
                        title: req.title,
                        url: req.attachmentUrl!,
                      })
                    }
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> View Attachment
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(previewAttachment)}
        onClose={() => setPreviewAttachment(null)}
        title={previewAttachment?.title ?? 'Maintenance Attachment'}
      >
        {previewAttachment && (
          <div className="space-y-3">
            <img
              src={previewAttachment.url}
              alt={previewAttachment.title}
              className="max-h-96 w-full rounded-xl object-contain"
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => setPreviewAttachment(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
};
