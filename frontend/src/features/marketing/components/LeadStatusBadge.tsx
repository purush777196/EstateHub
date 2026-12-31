import React from 'react';
import { Badge } from '@/components/ui';
import type { MarketingLeadStatus } from '@/features/marketing/services/marketingLead.service';

const LEAD_STATUS_STYLE: Record<
  MarketingLeadStatus,
  { label: string; variant: 'info' | 'warning' | 'success' | 'default' }
> = {
  NEW: { label: 'New', variant: 'info' },
  CONTACTED: { label: 'Contacted', variant: 'warning' },
  CONVERTED: { label: 'Converted', variant: 'success' },
  CLOSED: { label: 'Closed', variant: 'default' },
};

export interface LeadStatusBadgeProps {
  status: MarketingLeadStatus;
}

export const LeadStatusBadge: React.FC<LeadStatusBadgeProps> = ({ status }) => {
  const cfg = LEAD_STATUS_STYLE[status] ?? LEAD_STATUS_STYLE.NEW;
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
};
