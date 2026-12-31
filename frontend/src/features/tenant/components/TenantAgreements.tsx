import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Eye,
  FileText,
  RotateCcw,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { AgreementDetails } from '@/features/tenant/components/AgreementDetails';
import {
  tenantAgreementService,
  type AgreementFilterStatus,
  type TenantRentalAgreementDto,
} from '@/features/tenant/services/tenantAgreement.service';
import { ENV_CONFIG } from '@/services/apiClient';
import { usePropertyStore } from '@/store/propertyStore';
import { formatINR } from '@/utils';

export interface TenantAgreementsProps {
  onRenewLease?: (agreement: TenantRentalAgreementDto) => void;
}

export const TenantAgreements: React.FC<TenantAgreementsProps> = ({
  onRenewLease,
}) => {
  const requestLeaseRenewal = usePropertyStore((s) => s.requestLeaseRenewal);
  const [agreements, setAgreements] = useState<TenantRentalAgreementDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AgreementFilterStatus>('ALL');

  const [selectedAgreement, setSelectedAgreement] =
    useState<TenantRentalAgreementDto | null>(null);
  const [modalInitialView, setModalInitialView] = useState<'details' | 'preview'>(
    'details',
  );
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadAgreements = useCallback(async () => {
    setLoading(true);
    const res = await tenantAgreementService.listAgreements();
    if (res.success && res.data) {
      setAgreements(res.data.items);
    } else {
      toast.error(res.error ?? 'Failed to load rental agreements.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAgreements();
  }, [loadAgreements]);

  const filteredAgreements = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return agreements.filter((agr) => {
      if (statusFilter !== 'ALL' && agr.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        agr.propertyTitle.toLowerCase().includes(query) ||
        agr.propertyAddress.toLowerCase().includes(query) ||
        agr.ownerName.toLowerCase().includes(query) ||
        agr.id.toLowerCase().includes(query)
      );
    });
  }, [agreements, searchQuery, statusFilter]);

  const activeCount = useMemo(
    () =>
      agreements.filter(
        (a) =>
          a.status === 'ACTIVE' ||
          a.status === 'EXPIRING_SOON' ||
          a.status === 'RENEWAL_REQUESTED',
      ).length,
    [agreements],
  );
  const expiredCount = useMemo(
    () => agreements.filter((a) => a.status === 'EXPIRED').length,
    [agreements],
  );

  const openAgreementModal = async (
    agr: TenantRentalAgreementDto,
    view: 'details' | 'preview',
  ) => {
    setModalInitialView(view);
    setSelectedAgreement(agr);
    setDetailsLoading(true);
    const res = await tenantAgreementService.getAgreementDetails(agr.id);
    if (res.success && res.data) {
      setSelectedAgreement(res.data);
    } else if (res.error) {
      toast.error(res.error);
    }
    setDetailsLoading(false);
  };

  const handleDownloadPdf = async (agr: TenantRentalAgreementDto) => {
    setDownloadingId(agr.id);
    const res = await tenantAgreementService.downloadAgreementPdf(
      agr.id,
      agr.documentName ?? undefined,
    );
    if (res.success) {
      toast.success(`Downloaded ${res.data?.fileName ?? 'rental agreement PDF'}.`);
    } else {
      toast.error(
        res.error ?? 'Authorized rental agreement PDF is unavailable for download.',
      );
    }
    setDownloadingId(null);
  };

  const handleRequestRenewal = (agr: TenantRentalAgreementDto) => {
    const res = requestLeaseRenewal(agr.id);
    if (res.ok) {
      toast.success(res.message);
      setAgreements((prev) =>
        prev.map((item) =>
          item.id === agr.id ? { ...item, status: 'RENEWAL_REQUESTED' } : item,
        ),
      );
      if (selectedAgreement?.id === agr.id) {
        setSelectedAgreement((prev) =>
          prev ? { ...prev, status: 'RENEWAL_REQUESTED' } : prev,
        );
      }
    } else {
      toast.error(res.message);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Rental Agreements"
        subtitle={`Review active (${activeCount}) and expired (${expiredCount}) leases, remaining durations, terms, and authorized PDF documents.`}
      />

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Showing {filteredAgreements.length} of {agreements.length} agreements
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search rental agreements"
              placeholder="Search property, address, owner..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select
            aria-label="Filter agreements by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as AgreementFilterStatus)}
            className="w-full sm:w-44"
          >
            <option value="ALL">All Agreements</option>
            <option value="ACTIVE">Active</option>
            <option value="EXPIRING_SOON">Expiring Soon</option>
            <option value="RENEWAL_REQUESTED">Renewal Requested</option>
            <option value="EXPIRED">Expired</option>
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
          Loading rental agreements...
        </Card>
      ) : filteredAgreements.length === 0 ? (
        <Card className="space-y-3 p-8 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-400" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No rental agreements found.
          </p>
          <p className="text-xs text-slate-500">
            Active and past lease agreements will appear here once finalized with the property owner.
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
        <div className="grid gap-4 md:grid-cols-2">
          {filteredAgreements.map((agr) => (
            <Card key={agr.id} className="flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white">
                      {agr.propertyTitle}
                    </h3>
                    <p className="text-xs text-slate-500">{agr.propertyAddress}</p>
                    <p className="text-xs text-slate-500">Owner: {agr.ownerName}</p>
                  </div>
                  <StatusBadge status={agr.status} />
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
                  <div>
                    <p className="text-slate-500">Monthly Rent</p>
                    <p className="font-bold text-[#059669]">
                      {formatINR(agr.monthlyRent, 'RENT')}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Security Deposit</p>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {formatINR(agr.securityDeposit)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {agr.startDate} &rarr; {agr.endDate}
                  </span>
                  <span className="font-semibold text-[#059669]">
                    {agr.remainingDurationLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void openAgreementModal(agr, 'details')}
                >
                  <Eye className="h-3.5 w-3.5" /> Details
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void openAgreementModal(agr, 'preview')}
                >
                  <FileText className="h-3.5 w-3.5" /> Preview
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={agr.hasDocument ? 'secondary' : 'ghost'}
                  disabled={downloadingId === agr.id}
                  onClick={() => void handleDownloadPdf(agr)}
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingId === agr.id ? 'Downloading...' : 'Download PDF'}
                </Button>
                {onRenewLease && agr.status !== 'EXPIRED' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onRenewLease(agr)}
                  >
                    Renew Lease
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedAgreement)}
        onClose={() => setSelectedAgreement(null)}
        title={selectedAgreement?.propertyTitle ?? 'Rental Agreement'}
      >
        {selectedAgreement &&
          (detailsLoading ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Loading agreement details...
            </p>
          ) : (
            <AgreementDetails
              key={`${selectedAgreement.id}-${modalInitialView}`}
              agreement={selectedAgreement}
              initialView={modalInitialView}
              downloading={downloadingId === selectedAgreement.id}
              onDownload={(agr) => void handleDownloadPdf(agr)}
              onRequestRenewal={
                ENV_CONFIG.useMockApi ? handleRequestRenewal : undefined
              }
              onClose={() => setSelectedAgreement(null)}
            />
          ))}
      </Modal>
    </div>
  );
};
