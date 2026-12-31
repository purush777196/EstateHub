import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Eye,
  FileText,
  RotateCcw,
  Search,
  Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ApplicationStatusBadge } from '@/features/tenant/components/ApplicationStatusBadge';
import { ApplicationTimeline } from '@/features/tenant/components/ApplicationTimeline';
import {
  applicationStatusService,
  isApplicationWithdrawable,
  type RentalApplicationDetailsDto,
} from '@/features/tenant/services/applicationStatus.service';
import type { RentalApplicationStatus } from '@/types';
import { formatINR } from '@/utils';

type StatusFilter = 'ALL' | RentalApplicationStatus;

function formatTimestamp(value: string): string {
  if (!value) return '—';
  const datePart = value.slice(0, 10);
  if (value.length > 10 && value.includes('T')) {
    return `${datePart} ${value.slice(11, 16)} UTC`;
  }
  return datePart;
}

export interface TenantApplicationsProps {
  refreshKey?: number;
}

export const TenantApplications: React.FC<TenantApplicationsProps> = ({
  refreshKey = 0,
}) => {
  const [applications, setApplications] = useState<RentalApplicationDetailsDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  const [selectedDetails, setSelectedDetails] =
    useState<RentalApplicationDetailsDto | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [withdrawTarget, setWithdrawTarget] =
    useState<RentalApplicationDetailsDto | null>(null);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    const res = await applicationStatusService.listApplications();
    if (res.success && res.data) {
      setApplications(res.data.items);
    } else {
      toast.error(res.error ?? 'Failed to load rental applications.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications, refreshKey]);

  const filteredApplications = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'ALL' && app.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        app.propertyTitle.toLowerCase().includes(query) ||
        app.propertyCity.toLowerCase().includes(query) ||
        app.ownerName.toLowerCase().includes(query) ||
        app.id.toLowerCase().includes(query)
      );
    });
  }, [applications, searchQuery, statusFilter]);

  const handleOpenDetails = async (app: RentalApplicationDetailsDto) => {
    setSelectedDetails(app);
    setDetailsLoading(true);
    const res = await applicationStatusService.getApplicationDetails(app.id);
    if (res.success && res.data) {
      setSelectedDetails(res.data);
    } else if (res.error) {
      toast.error(res.error);
    }
    setDetailsLoading(false);
  };

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);

    const res = await applicationStatusService.withdrawApplication(
      withdrawTarget.id,
      withdrawReason,
    );

    if (!res.success || !res.data) {
      toast.error(res.error ?? 'Could not withdraw rental application.');
      setWithdrawing(false);
      return;
    }

    const updatedApp = res.data;
    setApplications((prev) =>
      prev.map((item) => (item.id === updatedApp.id ? updatedApp : item)),
    );
    if (selectedDetails?.id === updatedApp.id) {
      setSelectedDetails(updatedApp);
    }

    toast.success(`Application for ${updatedApp.propertyTitle} has been withdrawn.`);
    setWithdrawing(false);
    setWithdrawTarget(null);
    setWithdrawReason('');
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
  };

  return (
    <section className="space-y-4" aria-label="My Rental Applications">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            My Applications ({filteredApplications.length})
          </h3>
          <p className="text-xs text-slate-500">
            Track status progression, review owner decisions, and withdraw eligible pending applications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search applications"
              placeholder="Search property, city, owner..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            aria-label="Filter by application status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="w-full sm:w-44"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="WITHDRAWN">Withdrawn</option>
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
          Loading your rental applications...
        </Card>
      ) : filteredApplications.length === 0 ? (
        <Card className="space-y-3 p-8 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No matching rental applications found.
          </p>
          <p className="text-xs text-slate-500">
            Submit an application above or clear your search/status filters.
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
          {filteredApplications.map((app) => {
            const withdrawable =
              app.canWithdraw && isApplicationWithdrawable(app.status);
            return (
              <Card
                key={app.id}
                className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      {app.propertyTitle}
                    </h4>
                    <ApplicationStatusBadge status={app.status} />
                  </div>
                  <p className="text-xs text-slate-500">
                    {app.propertyCity} • Owner: {app.ownerName} •{' '}
                    <span className="font-semibold text-[#059669]">
                      {formatINR(app.monthlyRent, 'RENT')}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      Submitted: {formatTimestamp(app.submittedAt)}
                    </span>
                    <span>Updated: {formatTimestamp(app.lastUpdatedAt)}</span>
                    <span>Move-in: {app.moveInDate}</span>
                  </div>
                  {app.status === 'REJECTED' && app.rejectionReason && (
                    <div
                      role="note"
                      className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>Rejection reason: {app.rejectionReason}</span>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleOpenDetails(app)}
                  >
                    <Eye className="h-3.5 w-3.5" /> View Details
                  </Button>
                  {withdrawable && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                      onClick={() => setWithdrawTarget(app)}
                    >
                      <Undo2 className="h-3.5 w-3.5" /> Withdraw
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Application Details Modal */}
      <Modal
        open={Boolean(selectedDetails)}
        onClose={() => setSelectedDetails(null)}
        title={selectedDetails?.propertyTitle ?? 'Application Details'}
      >
        {selectedDetails && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div>
                <p className="text-xs text-slate-500">
                  {selectedDetails.propertyCity} • Owner: {selectedDetails.ownerName}
                </p>
                <p className="text-sm font-bold text-[#059669]">
                  {formatINR(selectedDetails.monthlyRent, 'RENT')}
                </p>
              </div>
              <ApplicationStatusBadge status={selectedDetails.status} />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-500">Submitted Date</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {formatTimestamp(selectedDetails.submittedAt)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Last Updated</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {formatTimestamp(selectedDetails.lastUpdatedAt)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Preferred Move-In</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {selectedDetails.moveInDate}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Lease Duration &amp; Occupants</p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {selectedDetails.leaseDurationMonths} months • {selectedDetails.occupantsCount} occupants
                </p>
              </div>
            </div>

            {selectedDetails.status === 'REJECTED' &&
              selectedDetails.rejectionReason && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Application Rejected</p>
                    <p>{selectedDetails.rejectionReason}</p>
                  </div>
                </div>
              )}

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Application Progress Timeline
              </h4>
              {detailsLoading ? (
                <p className="text-xs text-slate-500">Loading timeline...</p>
              ) : (
                <ApplicationTimeline
                  events={selectedDetails.timeline}
                  currentStatus={selectedDetails.status}
                />
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              {selectedDetails.canWithdraw &&
                isApplicationWithdrawable(selectedDetails.status) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
                    onClick={() => setWithdrawTarget(selectedDetails)}
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Withdraw Application
                  </Button>
                )}
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => setSelectedDetails(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Withdraw Confirmation Dialog */}
      <Modal
        open={Boolean(withdrawTarget)}
        onClose={() => {
          if (!withdrawing) {
            setWithdrawTarget(null);
            setWithdrawReason('');
          }
        }}
        title="Confirm Application Withdrawal"
      >
        {withdrawTarget && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Are you sure you want to withdraw your rental application for{' '}
              <strong className="text-slate-900 dark:text-white">
                {withdrawTarget.propertyTitle}
              </strong>
              ? Your application history will be preserved as Withdrawn.
            </p>
            <label className="block space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Withdrawal Reason (Optional)</span>
              <Textarea
                aria-label="Withdrawal Reason"
                rows={2}
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder="Share a brief reason (optional)..."
              />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={withdrawing}
                onClick={() => {
                  setWithdrawTarget(null);
                  setWithdrawReason('');
                }}
              >
                Keep Application
              </Button>
              <Button
                type="button"
                size="sm"
                variant="danger"
                disabled={withdrawing}
                onClick={() => void handleConfirmWithdraw()}
              >
                {withdrawing ? 'Withdrawing...' : 'Confirm Withdrawal'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
};
