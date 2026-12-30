import React from 'react';
import { Clock, Eye, MessageSquare, Search, UserCheck } from 'lucide-react';
import { PageHeader } from '@/components/common';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  Skeleton,
} from '@/components/ui';
import { PropertyEnquiryForm } from '@/features/buyer/components/PropertyEnquiryForm';
import { useEnquiries } from '@/features/buyer/hooks/useEnquiries';
import type { BuyerEnquiryStatus } from '@/features/buyer/services/enquiries.service';

const ENQUIRY_STATUS_META: Record<
  BuyerEnquiryStatus,
  { label: string; variant: 'warning' | 'info' | 'default' }
> = {
  PENDING: { label: 'Pending', variant: 'warning' },
  RESPONDED: { label: 'Responded', variant: 'info' },
  CLOSED: { label: 'Closed', variant: 'default' },
};

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export const BuyerEnquiries: React.FC = () => {
  const {
    enquiries,
    selectedEnquiry,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    loading,
    detailLoading,
    error,
    fetchEnquiries,
    submitEnquiry,
    openEnquiryDetails,
    closeEnquiryDetails,
    resetFilters,
  } = useEnquiries();

  return (
    <div className="space-y-6">
      <PageHeader
        title={`My Enquiries (${enquiries.length})`}
        subtitle="Send enquiries to sellers or assigned agents and track response history."
      />

      <Card className="space-y-3">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Send a New Property Enquiry
        </h3>
        <PropertyEnquiryForm onSubmitEnquiry={submitEnquiry} />
      </Card>

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <Input
            aria-label="Search enquiries"
            placeholder="Search by property, subject, recipient, or message..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Filter enquiries by status"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'ALL' | BuyerEnquiryStatus)
          }
          className="sm:w-48"
        >
          <option value="ALL">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="RESPONDED">Responded</option>
          <option value="CLOSED">Closed</option>
        </Select>
      </Card>

      {loading ? (
        <div className="space-y-3" aria-label="Loading enquiries">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : error ? (
        <ErrorState
          title="Enquiries Unavailable"
          message={error}
          onRetry={() => void fetchEnquiries(search, statusFilter)}
        />
      ) : enquiries.length === 0 ? (
        <EmptyState
          title="No matching enquiries"
          description="Try clearing your search or status filter, or send a new enquiry above."
          action={
            <Button variant="outline" onClick={resetFilters}>
              Clear Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {enquiries.map((enquiry) => {
            const statusMeta = ENQUIRY_STATUS_META[enquiry.status];
            return (
              <Card
                key={enquiry.id}
                className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {enquiry.subject}
                    </h4>
                    <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                    <Badge variant="gold">
                      {enquiry.recipientRole === 'AGENT' ? 'Assigned Agent' : 'Seller'}:{' '}
                      {enquiry.recipientName}
                    </Badge>
                  </div>
                  <p className="text-xs font-medium text-[#059669]">
                    {enquiry.propertyTitle}
                    {enquiry.propertyCity ? ` • ${enquiry.propertyCity}` : ''}
                  </p>
                  <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {enquiry.message}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" />
                    Sent {formatDateTime(enquiry.createdAt)} &bull; {enquiry.responses.length}{' '}
                    {enquiry.responses.length === 1 ? 'response' : 'responses'}
                  </p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void openEnquiryDetails(enquiry.id)}
                >
                  <Eye className="h-4 w-4" /> View Details
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selectedEnquiry)}
        onClose={closeEnquiryDetails}
        title={selectedEnquiry?.subject ?? 'Enquiry Details'}
        maxWidth="max-w-2xl"
      >
        {detailLoading ? (
          <Skeleton className="h-40" />
        ) : (
          selectedEnquiry && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {selectedEnquiry.propertyTitle}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <UserCheck className="h-3.5 w-3.5 text-[#059669]" />
                    Routed to {selectedEnquiry.recipientRole === 'AGENT' ? 'Assigned Agent' : 'Seller'}:{' '}
                    <strong>{selectedEnquiry.recipientName}</strong>
                  </p>
                </div>
                <Badge variant={ENQUIRY_STATUS_META[selectedEnquiry.status].variant}>
                  {ENQUIRY_STATUS_META[selectedEnquiry.status].label}
                </Badge>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/60">
                <p className="mb-1 font-semibold text-slate-700 dark:text-slate-200">
                  Your Enquiry ({formatDateTime(selectedEnquiry.createdAt)})
                </p>
                <p className="text-slate-700 dark:text-slate-300">{selectedEnquiry.message}</p>
              </div>

              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-500 uppercase">
                  <MessageSquare className="h-3.5 w-3.5 text-[#059669]" /> Response History (
                  {selectedEnquiry.responses.length})
                </h4>

                {selectedEnquiry.responses.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
                    {selectedEnquiry.status === 'CLOSED' ? 'This enquiry was closed without a reply.'
                      : `No responses yet. Awaiting reply from ${selectedEnquiry.recipientName}.`}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedEnquiry.responses.map((reply) => (
                      <div
                        key={reply.id}
                        className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 text-xs dark:border-emerald-900/40 dark:bg-emerald-950/30"
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span className="font-bold text-emerald-900 dark:text-emerald-200">
                            {reply.senderName} ({reply.senderRole})
                          </span>
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            {formatDateTime(reply.createdAt)}
                          </span>
                        </div>
                        <p className="text-emerald-950 dark:text-emerald-100">{reply.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
};
