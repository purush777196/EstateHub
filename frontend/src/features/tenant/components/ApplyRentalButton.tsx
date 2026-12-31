import React, { useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { RentalApplicationForm } from '@/features/tenant/components/RentalApplicationForm';
import type { TenantRentalApplicationDto } from '@/features/tenant/services/rentalApplication.service';
import type { Property } from '@/types';

export interface ApplyRentalButtonProps {
  property: Property;
  size?: 'sm' | 'md';
  variant?: 'primary' | 'secondary' | 'outline';
  className?: string;
  onApplied?: (application: TenantRentalApplicationDto) => void;
}

export const ApplyRentalButton: React.FC<ApplyRentalButtonProps> = ({
  property,
  size = 'sm',
  variant = 'secondary',
  className,
  onApplied,
}) => {
  const [open, setOpen] = useState(false);

  if (property.intent !== 'RENT') {
    return null;
  }

  const isAvailable = property.listingStatus === 'PUBLISHED';

  return (
    <>
      <Button
        type="button"
        size={size}
        variant={variant}
        disabled={!isAvailable}
        className={className}
        onClick={() => setOpen(true)}
      >
        <FileCheck2 className="h-3.5 w-3.5" /> Apply for Rent
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Rental Application: ${property.title}`}
        maxWidth="max-w-xl"
      >
        <RentalApplicationForm
          property={property}
          onCancel={() => setOpen(false)}
          onSubmitted={(app) => {
            setOpen(false);
            onApplied?.(app);
          }}
        />
      </Modal>
    </>
  );
};
