import React from 'react';
import { Badge } from '@/components/ui';
import type { RentalApplicationStatus } from '@/types';

const STATUS_BADGE_CONFIG: Record<
  RentalApplicationStatus,
  { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'info' }
> = {
  SUBMITTED: { label: 'Submitted', variant: 'info' },
  UNDER_REVIEW: { label: 'Under Review', variant: 'warning' },
  APPROVED: { label: 'Approved', variant: 'success' },
  REJECTED: { label: 'Rejected', variant: 'danger' },
  WITHDRAWN: { label: 'Withdrawn', variant: 'default' },
};

export interface ApplicationStatusBadgeProps {
  status: RentalApplicationStatus | string;
  className?: string;
}

export const ApplicationStatusBadge: React.FC<ApplicationStatusBadgeProps> = ({
  status,
  className,
}) => {
  const normalized = status.toUpperCase() as RentalApplicationStatus;
  const config = STATUS_BADGE_CONFIG[normalized] ?? {
    label: status.replace(/_/g, ' '),
    variant: 'default' as const,
  };

  return (
    <Badge
      variant={config.variant}
      className={className}
      aria-label={`Application status: ${config.label}`}
    >
      {config.label}
    </Badge>
  );
};
