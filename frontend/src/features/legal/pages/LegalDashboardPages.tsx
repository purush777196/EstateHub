import React, { useState } from 'react';
import { FileText, FolderOpen, Gavel, Scale, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable, StatCard } from '@/components/dashboard';
import { Badge, Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { usePropertyStore } from '@/store/propertyStore';
import type { DocumentReviewStatus, LegalDocument } from '@/types';

export const LegalOverviewPage: React.FC = () => {
  const { legalDocuments, rentalAgreements, legalDisputes } = usePropertyStore();
  const pending = legalDocuments.filter((d) => d.status === 'PENDING' || d.status === 'UNDER_REVIEW').length;
  const approved = legalDocuments.filter((d) => d.status === 'APPROVED').length;
  const expiring = rentalAgreements.filter((a) => a.status === 'EXPIRING_SOON').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Legal & Documentation Hub (Simulated)"
        subtitle="Simulated legal document review, compliance checklists, and dispute tracking. Not legally binding."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Documents" value={legalDocuments.length} icon={<FolderOpen className="h-5 w-5" />} />
        <StatCard title="Pending Legal Reviews" value={pending} icon={<Scale className="h-5 w-5" />} accent="amber" />
        <StatCard title="Approved Documents" value={approved} icon={<FileText className="h-5 w-5" />} accent="emerald" />
        <StatCard title="Open Disputes / Expiring" value={legalDisputes.filter((d) => d.status !== 'RESOLVED').length + expiring} icon={<Gavel className="h-5 w-5" />} accent="navy" />
      </div>
    </div>
  );
};

export const LegalDocumentsPage: React.FC = () => {
  const legalDocuments = usePropertyStore((s) => s.legalDocuments);
  const [preview, setPreview] = useState<LegalDocument | null>(null);

  return (
    <div className="space-y-6">
      <PageHeader title="Document Repository" subtitle="Search title deeds, RERA filings, sale agreements, and NOCs." />
      <DataTable
        data={legalDocuments as unknown as Record<string, unknown>[]}
        exportFilename="legal-repository"
        columns={[
          { key: 'title', header: 'Document Title', sortable: true },
          { key: 'category', header: 'Category' },
          { key: 'partyA', header: 'Party A' },
          { key: 'version', header: 'Version' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'preview',
            header: 'Inspect',
            render: (r) => (
              <Button size="sm" variant="outline" onClick={() => setPreview(r as unknown as LegalDocument)}>
                Preview
              </Button>
            ),
          },
        ]}
      />
      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.title ?? 'Document Preview'}>
        {preview && (
          <div className="space-y-3 text-xs">
            <Badge variant="gold">Simulated Legal Document ({preview.version})</Badge>
            <p><strong>Property:</strong> {preview.propertyTitle}</p>
            <p><strong>Parties:</strong> {preview.partyA} &amp; {preview.partyB}</p>
            <p><strong>Officer:</strong> {preview.officerName}</p>
            <p className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              {preview.reviewComments}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const LegalAgreementsPage: React.FC = () => {
  const { legalDocuments, rentalAgreements } = usePropertyStore();
  const saleDocs = legalDocuments.filter((d) => d.category === 'SALE_AGREEMENT');
  return (
    <div className="space-y-6">
      <PageHeader title="Sale & Rental Agreement Drafts" subtitle="Inspect buyer-seller sale drafts and active lease terms." />
      <DataTable
        data={saleDocs as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Sale Draft' },
          { key: 'partyA', header: 'Seller' },
          { key: 'partyB', header: 'Buyer' },
          { key: 'version', header: 'Version' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
      <DataTable
        data={rentalAgreements as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Rental Property' },
          { key: 'ownerName', header: 'Owner' },
          { key: 'tenantName', header: 'Tenant' },
          { key: 'endDate', header: 'Expiry Date' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const LegalReviewQueuePage: React.FC = () => {
  const { legalDocuments, reviewLegalDocument } = usePropertyStore();
  const [comments, setComments] = useState<Record<string, string>>({});

  return (
    <div className="space-y-6">
      <PageHeader title="Legal Review Queue" subtitle="Approve, request corrections, or reject simulated legal documents." />
      <DataTable
        data={legalDocuments as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Document' },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'review',
            header: 'Review Actions',
            render: (r) => {
              const id = String(r.id);
              const handleDecision = (status: DocumentReviewStatus) => {
                const res = reviewLegalDocument(
                  id,
                  status,
                  comments[id] || `Updated to ${status} by Legal Officer (simulated).`,
                );
                if (res.ok) toast.success(res.message);
              };
              return (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Input
                    placeholder="Review comment..."
                    value={comments[id] ?? ''}
                    onChange={(e) => setComments((s) => ({ ...s, [id]: e.target.value }))}
                    className="h-8 w-36 text-xs"
                  />
                  <Button size="sm" variant="secondary" onClick={() => handleDecision('APPROVED')}>
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDecision('CORRECTIONS_REQUESTED')}>
                    Corrections
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleDecision('REJECTED')}>
                    Reject
                  </Button>
                </div>
              );
            },
          },
        ]}
      />
    </div>
  );
};

export const LegalComplianceExpiryPage: React.FC = () => {
  const rentalAgreements = usePropertyStore((s) => s.rentalAgreements);
  const expiring = rentalAgreements.filter((a) => a.status === 'EXPIRING_SOON' || a.status === 'EXPIRED');
  const [checks, setChecks] = useState([
    { label: 'RERA Registration & Filing Verification (Simulated)', done: true },
    { label: 'Title Chain Continuity (30-Year Mock Check)', done: true },
    { label: 'Municipal Tax & Encumbrance Clearance', done: false },
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance Checklist & Agreement Expiry"
        subtitle="Track simulated RERA compliance items and upcoming lease renewals."
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => toast.success(`Sent expiry reminders for ${expiring.length} agreements.`)}
          >
            Send Expiry Reminders
          </Button>
        }
      />
      <Card className="space-y-2.5">
        <h3 className="text-sm font-bold">Property Compliance Checklist (Simulated)</h3>
        {checks.map((c, idx) => (
          <label key={c.label} className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800">
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={c.done}
                onChange={() =>
                  setChecks((prev) => prev.map((x, i) => (i === idx ? { ...x, done: !x.done } : x)))
                }
                className="accent-[#059669]"
              />
              {c.label}
            </span>
            <StatusBadge status={c.done ? 'APPROVED' : 'PENDING'} />
          </label>
        ))}
      </Card>
      <Card className="flex items-center gap-3 bg-amber-50/70 dark:bg-amber-950/20">
        <ShieldAlert className="h-5 w-5 text-amber-600" />
        <p className="text-xs text-amber-900 dark:text-amber-200">
          {expiring.length} simulated rental agreements are expiring soon or expired.
        </p>
      </Card>
      <DataTable
        data={expiring as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property' },
          { key: 'tenantName', header: 'Tenant' },
          { key: 'endDate', header: 'Expiry Date' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
    </div>
  );
};

export const LegalDisputesAuditPage: React.FC = () => {
  const { legalDisputes, auditLogs, updateDisputeStatus } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="Dispute Resolution & Audit History" subtitle="Manage simulated property disputes and review historical legal actions." />
      <DataTable
        data={legalDisputes as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'title', header: 'Dispute Case' },
          { key: 'category', header: 'Category' },
          { key: 'priority', header: 'Priority', render: (r) => <StatusBadge status={String(r.priority)} /> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'act',
            header: 'Update Status',
            render: (r) => (
              <Select
                value={String(r.status)}
                onChange={(e) => {
                  updateDisputeStatus(String(r.id), e.target.value as 'OPEN' | 'IN_REVIEW' | 'RESOLVED');
                  toast.success('Dispute status updated.');
                }}
                className="h-8 w-32 text-xs"
              >
                <option value="OPEN">OPEN</option>
                <option value="IN_REVIEW">IN_REVIEW</option>
                <option value="RESOLVED">RESOLVED</option>
              </Select>
            ),
          },
        ]}
      />
      <DataTable
        data={auditLogs.slice(0, 10) as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'timestamp', header: 'Timestamp' },
          { key: 'actorName', header: 'Actor' },
          { key: 'action', header: 'Action' },
          { key: 'details', header: 'Details' },
        ]}
      />
    </div>
  );
};

export const LegalSettingsPage: React.FC = () => <UserProfileSettingsPage />;
