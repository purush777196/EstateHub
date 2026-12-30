import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileCheck2, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { ChartCard, DataTable, StatCard } from '@/components/dashboard';
import { Badge, Button, Card, Input, Modal, StatusBadge, Textarea } from '@/components/ui';
import { UserProfileSettingsPage } from '@/pages/auth/AuthPages';
import { usePropertyStore } from '@/store/propertyStore';

export const VerificationOverviewPage: React.FC = () => {
  const verifications = usePropertyStore((s) => s.verifications);
  const pending = verifications.filter((v) => v.status === 'PENDING').length;
  const underReview = verifications.filter((v) => v.status === 'UNDER_REVIEW').length;
  const approved = verifications.filter((v) => v.status === 'VERIFIED').length;
  const rejected = verifications.filter((v) => v.status === 'REJECTED').length;

  const chartData = [
    { status: 'Pending', count: pending },
    { status: 'Under Review', count: underReview },
    { status: 'Verified', count: approved },
    { status: 'Rejected', count: rejected },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Property Verification Command (Simulated)"
        subtitle="All verification decisions are simulated frontend workflows and do not claim government registry validation."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Requests" value={verifications.length} icon={<ShieldCheck className="h-5 w-5" />} />
        <StatCard title="Pending Queue" value={pending + underReview} icon={<ClipboardCheck className="h-5 w-5" />} accent="amber" />
        <StatCard title="Simulated Approved" value={approved} icon={<CheckCircle2 className="h-5 w-5" />} accent="emerald" />
        <StatCard title="Rejected" value={rejected} icon={<ShieldAlert className="h-5 w-5" />} accent="navy" />
      </div>
      <ChartCard
        title="Verification Queue Breakdown"
        data={chartData}
        xKey="status"
        series={[{ key: 'count', label: 'Properties', color: '#059669' }]}
      />
    </div>
  );
};

export const VerificationQueuePage: React.FC = () => {
  const { verifications, decideVerification } = usePropertyStore();
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verification Requests & Decisions"
        subtitle="Approve or reject simulated property requests; Seller & Public badges update live."
      />
      <DataTable
        data={verifications as unknown as Record<string, unknown>[]}
        exportFilename="verification-requests"
        columns={[
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'city', header: 'City', sortable: true },
          { key: 'sellerName', header: 'Seller' },
          { key: 'priority', header: 'Priority', render: (r) => <StatusBadge status={String(r.priority)} /> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Simulated Decision',
            render: (r) => {
              const id = String(r.id);
              return (
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const res = decideVerification(id, 'UNDER_REVIEW', 'Assigned to field inspector (simulated)');
                      if (res.ok) toast.success(res.message);
                    }}
                  >
                    Review
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const res = decideVerification(id, 'VERIFIED', 'All mock deeds matched checklist.');
                      if (res.ok) toast.success(res.message);
                    }}
                  >
                    Approve (Demo)
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setRejectTarget(id)}
                  >
                    Reject
                  </Button>
                </div>
              );
            },
          },
        ]}
      />

      <Modal open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="Reject Verification Request">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim()) {
              toast.error('Rejection reason is required.');
              return;
            }
            if (rejectTarget) {
              const res = decideVerification(rejectTarget, 'REJECTED', undefined, reason.trim());
              if (res.ok) toast.success(res.message);
            }
            setReason('');
            setRejectTarget(null);
          }}
          className="space-y-3"
        >
          <Textarea
            rows={3}
            placeholder="Specify missing documents or mismatch reason..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" variant="danger" className="w-full">
            Confirm Rejection
          </Button>
        </form>
      </Modal>
    </div>
  );
};

export const VerificationDocumentsPage: React.FC = () => {
  const verifications = usePropertyStore((s) => s.verifications);
  const [selected, setSelected] = useState(verifications[0]);

  if (!selected) return null;

  return (
    <div className="space-y-6">
      <PageHeader title="Simulated Document Verification" subtitle="Inspect sale deed, encumbrance certificate, tax receipt, and building approval checklists." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-2">
          <h3 className="text-sm font-bold">Select Submission</h3>
          <div className="max-h-96 space-y-1.5 overflow-y-auto">
            {verifications.slice(0, 12).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelected(v)}
                className={`flex w-full items-center justify-between rounded-xl p-2.5 text-left text-xs ${
                  selected.id === v.id ? 'bg-emerald-50 font-bold text-[#059669] dark:bg-emerald-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="truncate">{v.propertyTitle}</span>
                <StatusBadge status={v.status} />
              </button>
            ))}
          </div>
        </Card>

        <Card className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <Badge variant="gold">Simulated Document Preview</Badge>
              <h3 className="mt-1 font-display text-lg font-bold">{selected.propertyTitle}</h3>
              <p className="text-xs text-slate-500">Seller: {selected.sellerName} &bull; RERA: {selected.reraNumber ?? 'N/A'}</p>
            </div>
            <StatusBadge status={selected.status} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { label: 'Sale Deed (Simulated)', ok: selected.documentsChecklist.saleDeed },
              { label: 'Encumbrance Certificate (Simulated)', ok: selected.documentsChecklist.encumbranceCertificate },
              { label: 'Property Tax Receipt (Simulated)', ok: selected.documentsChecklist.taxReceipt },
              { label: 'Building Approval Plan (Simulated)', ok: selected.documentsChecklist.buildingApproval },
            ].map((doc) => (
              <div key={doc.label} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
                <span className="flex items-center gap-2 font-medium">
                  <FileCheck2 className="h-4 w-4 text-[#059669]" />
                  {doc.label}
                </span>
                {doc.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                ) : (
                  <XCircle className="h-4 w-4 text-[#DC2626]" />
                )}
              </div>
            ))}
          </div>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            Officer Notes: {selected.inspectionNotes || 'Pending physical verification check.'}
          </p>
        </Card>
      </div>
    </div>
  );
};

export const VerificationInspectionsPage: React.FC = () => {
  const { verifications, decideVerification } = usePropertyStore();
  const [notes, setNotes] = useState<Record<string, string>>({});
  return (
    <div className="space-y-6">
      <PageHeader title="RERA Checks & Property Inspections" subtitle="Schedule site inspections and record simulated field condition notes." />
      <DataTable
        data={verifications as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'propertyTitle', header: 'Property' },
          { key: 'reraNumber', header: 'RERA ID (Demo)' },
          { key: 'inspectionDate', header: 'Inspection Date' },
          {
            key: 'notes',
            header: 'Condition Report',
            render: (r) => (
              <div className="flex gap-1.5">
                <Input
                  placeholder={String(r.inspectionNotes ?? 'Condition note...')}
                  value={notes[String(r.id)] ?? ''}
                  onChange={(e) => setNotes((s) => ({ ...s, [String(r.id)]: e.target.value }))}
                  className="h-8 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    decideVerification(String(r.id), r.status as never, notes[String(r.id)] || 'Inspection logged');
                    toast.success('Inspection note saved.');
                  }}
                >
                  Save
                </Button>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
};

export const VerificationReportsPage: React.FC = () => {
  const { verifications, auditLogs } = usePropertyStore();
  return (
    <div className="space-y-6">
      <PageHeader title="Simulated Verification Reports & Audit History" subtitle="Download demo compliance summaries and inspect verification officer logs." />
      <DataTable
        data={verifications as unknown as Record<string, unknown>[]}
        exportFilename="simulated-verification-report"
        columns={[
          { key: 'id', header: 'Report ID' },
          { key: 'propertyTitle', header: 'Property' },
          { key: 'officerName', header: 'Officer' },
          { key: 'submittedAt', header: 'Submitted' },
          { key: 'status', header: 'Simulated Result', render: (r) => <StatusBadge status={String(r.status)} /> },
        ]}
      />
      <DataTable
        data={auditLogs.slice(0, 12) as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'timestamp', header: 'Timestamp' },
          { key: 'actorName', header: 'Officer / Actor' },
          { key: 'action', header: 'Action' },
          { key: 'details', header: 'Details' },
        ]}
      />
    </div>
  );
};

export const VerificationSettingsPage: React.FC = () => <UserProfileSettingsPage />;
