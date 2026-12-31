import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { CampaignForm } from '@/features/marketing/components/CampaignForm';
import type { MarketingCampaign } from '@/types';

export interface CreateCampaignProps {
  onCreated: (campaign: MarketingCampaign) => void;
}

export const CreateCampaign: React.FC<CreateCampaignProps> = ({ onCreated }) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => setOpen(true)}
      >
        <Plus className="h-4 w-4" /> Create Campaign
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create Marketing Campaign (Draft)"
      >
        <CampaignForm
          onCreated={(created) => {
            setOpen(false);
            onCreated(created);
          }}
          onCancel={() => setOpen(false)}
        />
      </Modal>
    </>
  );
};
