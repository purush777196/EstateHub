import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import {
  marketingReportService,
  type MarketingReportFilters,
} from '@/features/marketing/services/marketingReport.service';

export interface ExportReportButtonProps {
  filters: MarketingReportFilters;
  disabled?: boolean;
}

export const ExportReportButton: React.FC<ExportReportButtonProps> = ({
  filters,
  disabled = false,
}) => {
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    setExporting(true);
    const res = await marketingReportService.exportReportCsv(filters);
    setExporting(false);

    if (!res.success || !res.data) {
      toast.error(res.error ?? res.message ?? 'Failed to download CSV report');
      return;
    }

    toast.success(
      `Downloaded ${res.data.filename} (${res.data.rowCount} campaign record${
        res.data.rowCount === 1 ? '' : 's'
      }).`,
    );
  };

  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={() => void handleExport()}
      disabled={exporting || disabled}
      aria-label="Download CSV report"
    >
      <Download className="mr-1.5 h-3.5 w-3.5" />
      {exporting ? 'Exporting...' : 'Download CSV'}
    </Button>
  );
};
