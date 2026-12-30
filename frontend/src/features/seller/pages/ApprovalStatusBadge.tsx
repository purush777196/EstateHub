import { StatusBadge } from '@/components/ui';

export default function ApprovalStatusBadge({ status }: { status: string }) {
  return <StatusBadge status={status === 'PENDING_APPROVAL' ? 'PENDING' : status} />;
}
