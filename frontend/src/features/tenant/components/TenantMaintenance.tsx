import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Button, Card } from '@/components/ui';
import { MaintenanceHistory } from '@/features/tenant/components/MaintenanceHistory';
import { MaintenanceRequestForm } from '@/features/tenant/components/MaintenanceRequestForm';
import { tenantMaintenanceService } from '@/features/tenant/services/tenantMaintenance.service';
import { usePropertyStore } from '@/store/propertyStore';
import type { MaintenanceRequest } from '@/types';

export const TenantMaintenance: React.FC = () => {
  const rentalAgreements = usePropertyStore((s) => s.rentalAgreements);
  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    const res = await tenantMaintenanceService.listRequests();
    if (res.success && res.data) {
      setRequests(res.data.items);
    } else {
      toast.error(res.error ?? 'Failed to load maintenance requests.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance Requests"
        subtitle="Submit repair tickets with priority levels and photos, and track owner assignment through resolution."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setFormOpen((prev) => !prev)}
          >
            {formOpen ? (
              <>
                <Wrench className="h-4 w-4" /> Hide Form
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" /> Create Maintenance Request
              </>
            )}
          </Button>
        }
      />

      {formOpen && (
        <Card className="space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            New Maintenance Request
          </h3>
          <MaintenanceRequestForm
            agreements={rentalAgreements}
            onCreated={(created) => {
              setRequests((prev) => [created, ...prev]);
              setFormOpen(false);
            }}
            onCancel={() => setFormOpen(false)}
          />
        </Card>
      )}

      <MaintenanceHistory requests={requests} loading={loading} />
    </div>
  );
};
