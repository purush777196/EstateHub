import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, StatusBadge } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';
import { formatINR } from '@/utils';

interface OwnerApplicationItem {
  id: string;
  applicantName: string;
  applicantPhone: string;
  tenantEmail: string;
  employmentInfo: string;
  propertyTitle: string;
  city: string;
  monthlyRent: number;
  status: string;
}

export const OwnerApplicationsReview: React.FC = () => {
  const [apps, setApps] = useState<OwnerApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadApplications = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<OwnerApplicationItem[]>('/owner/applications');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load applications');
      }
      setApps(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load applications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadApplications();
  }, []);

  const decide = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const result = await backendApiClient.patch<OwnerApplicationItem>(
        `/owner/applications/${id}/decision`,
        { decision },
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not save decision');
      }
      toast.success(`Application ${decision.toLowerCase()}. Tenant notified.`);
      setApps((prev) => prev.map((a) => (a.id === id ? result.data! : a)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save decision');
    }
  };

  if (loading) {
    return <p role="status" className="text-sm text-slate-600">Loading rental applications…</p>;
  }

  if (error) {
    return (
      <Card>
        <p className="mb-3 text-sm text-red-600">{error}</p>
        <Button variant="outline" onClick={() => void loadApplications()}>Try again</Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rental Application Review"
        subtitle="Review applicant details and approve or reject incoming rental applications."
      />
      <DataTable
        data={apps as unknown as Record<string, unknown>[]}
        columns={[
          { key: 'applicantName', header: 'Applicant', sortable: true },
          { key: 'applicantPhone', header: 'Phone' },
          { key: 'employmentInfo', header: 'Employment' },
          { key: 'propertyTitle', header: 'Property', sortable: true },
          { key: 'monthlyRent', header: 'Rent', render: (r) => formatINR(Number(r.monthlyRent), 'RENT') },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: 'actions',
            header: 'Decision',
            render: (r) => {
              const status = String(r.status);
              if (status !== 'SUBMITTED' && status !== 'UNDER_REVIEW') {
                return <span className="text-xs text-slate-500">Finalized</span>;
              }
              return (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void decide(String(r.id), 'APPROVED')}>
                    <Check className="h-3.5 w-3.5" /> Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void decide(String(r.id), 'REJECTED')}>
                    <X className="h-3.5 w-3.5" /> Reject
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

export default OwnerApplicationsReview;
