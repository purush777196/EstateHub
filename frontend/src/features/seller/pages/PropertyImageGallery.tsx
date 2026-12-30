import { useState } from 'react';
import { ArrowLeft, ArrowRight, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog } from '@/components/ui';

export interface GalleryImage {
  id: string;
  url: string;
  isCover: boolean;
  sortOrder: number;
}

interface Props {
  images: GalleryImage[];
  busy: boolean;
  onChange: (action: 'cover' | 'remove' | 'reorder', image: GalleryImage, next: GalleryImage[]) => void;
}

export default function PropertyImageGallery({ images, busy, onChange }: Props) {
  const [removing, setRemoving] = useState<GalleryImage>();
  function move(index: number, offset: number) {
    const next = images.slice();
    next.splice(index + offset, 0, ...next.splice(index, 1));
    onChange('reorder', images[index], next);
  }

  return <>
    <div className="grid gap-3 sm:grid-cols-2">
      {images.map((image, i) => <div key={image.id} className="space-y-2 rounded-xl border p-2">
        <img src={image.url} alt={'Property photo ' + (i + 1)} className="h-36 w-full rounded-lg object-cover" />
        <Button size="sm" variant={image.isCover ? 'secondary' : 'outline'} disabled={busy || image.isCover}
          onClick={() => onChange('cover', image, images.map(item => ({ ...item, isCover: item.id === image.id })))}>
          {image.isCover ? 'Primary cover' : 'Set as cover'}
        </Button>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" aria-label={'Move image ' + (i + 1) + ' earlier'}
            disabled={busy || i === 0} onClick={() => move(i, -1)}><ArrowLeft size={15} /></Button>
          <Button size="sm" variant="outline" aria-label={'Move image ' + (i + 1) + ' later'}
            disabled={busy || i === images.length - 1} onClick={() => move(i, 1)}><ArrowRight size={15} /></Button>
          <Button size="sm" variant="danger" aria-label={'Remove image ' + (i + 1)}
            disabled={busy} onClick={() => setRemoving(image)}><Trash2 size={15} /></Button>
        </div>
      </div>)}
    </div>
    <ConfirmDialog open={!!removing} title="Remove this image?" danger confirmLabel="Remove image"
      description={removing?.isCover ? 'The next available image will become the cover.' : 'This removes the image from the property gallery.'}
      onCancel={() => setRemoving(undefined)} onConfirm={() => {
        if (!removing) return;
        const next = images.filter(item => item.id !== removing.id);
        if (removing.isCover && next.length) next[0] = { ...next[0], isCover: true };
        onChange('remove', removing, next);
        setRemoving(undefined);
      }} />
  </>;
}
