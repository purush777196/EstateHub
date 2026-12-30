import { Button } from '@/components/ui';

interface Props {
  archived: boolean;
  count: number;
  onChange: (archived: boolean) => void;
}

export default function ArchivedProperties({ archived, count, onChange }: Props) {
  return <div role="group" aria-label="Property listings" className="flex flex-wrap gap-2">
    <Button variant={archived ? 'outline' : 'primary'} aria-pressed={!archived} onClick={() => onChange(false)}>
      Current listings
    </Button>
    <Button variant={archived ? 'primary' : 'outline'} aria-pressed={archived} onClick={() => onChange(true)}>
      Archived properties ({count})
    </Button>
  </div>;
}
