import { useState } from 'react';
import { toast } from 'sonner';
import { Button, Input } from '@/components/ui';
import { backendApiClient, ENV_CONFIG } from '@/services/apiClient';
import PropertyImageGallery, { type GalleryImage } from './PropertyImageGallery';
import { demoGallery, saveDemoGallery, uploadImages, validateFile } from './propertyMedia';

interface Props {
  id: string;
  initial?: GalleryImage[];
  onSaved?: (images: GalleryImage[]) => void;
}

export default function PropertyImageUploader({ id, initial, onSaved }: Props) {
  const [images, setImages] = useState(() => initial ?? demoGallery(id));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [dragging, setDragging] = useState(false);
  const [url, setUrl] = useState('');
  const path = '/seller/properties/' + id + '/images';

  async function run(task: () => Promise<GalleryImage[]>, message: string) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await task();
      setImages(result);
      onSaved?.(result);
      toast.success(message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update images');
    } finally {
      setBusy(false);
      setProgress(undefined);
    }
  }

  function append(urls: string[]) {
    if (images.length + urls.length > 10) throw new Error('Maximum 10 images per property');
    return saveDemoGallery(id, [...images, ...urls.map((url, index) => ({
      id: crypto.randomUUID(), url, sortOrder: images.length + index, isCover: !images.length && !index,
    }))]);
  }

  function select(files: File[]) {
    if (!files.length || busy) return;
    if (files.length + images.length > 10) return void toast.error('Maximum 10 images per property');
    void run(async () => {
      setProgress(0);
      for (const [i, file] of files.entries()) {
        await validateFile(file);
        if (ENV_CONFIG.useMockApi) setProgress(Math.round((i + 1) * 100 / files.length));
      }
      if (!ENV_CONFIG.useMockApi) return uploadImages(path, files, setProgress);
      return append(files.map(file => URL.createObjectURL(file)));
    }, 'Images added to gallery');
  }

  return <section className="space-y-4" aria-busy={busy}>
    <h3 className="font-semibold">Property images · {images.length}/10</h3>
    <label className={'block cursor-pointer rounded-xl border-2 border-dashed p-5 text-center ' +
      (dragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300')}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); select(Array.from(e.dataTransfer.files)); }}>
      <span className="block text-sm font-medium">Drop images here or select files</span>
      <span className="text-xs">JPG, PNG or WebP · 5 MB each</span>
      <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="mt-3 block w-full text-sm"
        disabled={busy || images.length >= 10} onChange={e => {
          select(Array.from(e.target.files ?? []));
          e.target.value = '';
        }} />
    </label>
    {progress !== undefined && <div role="status" className="text-sm">
      {progress === 100 ? 'Processing images…' : 'Uploading images · ' + progress + '%'}
      <progress className="w-full" value={progress} max={100} aria-label="Image upload" />
    </div>}
    <PropertyImageGallery images={images} busy={busy} onChange={(action, image, next) => {
      void run(async () => {
        if (ENV_CONFIG.useMockApi) {
          const result = saveDemoGallery(id, next);
          if (action === 'remove' && image.url.startsWith('blob:')) URL.revokeObjectURL(image.url);
          return result;
        }
        const result = action === 'remove'
          ? await backendApiClient.delete<GalleryImage[]>(path + '/' + image.id)
          : await backendApiClient.patch<GalleryImage[]>(path + '/' + action,
              action === 'cover' ? { imageId: image.id } : { imageIds: next.map(item => item.id) });
        if (!result.success || !result.data) throw new Error(result.error || 'Image update failed');
        return result.data;
      }, { remove: 'Image removed', cover: 'Cover updated', reorder: 'Image order saved' }[action]);
    }} />
    {ENV_CONFIG.useMockApi && <div className="flex gap-2">
      <Input placeholder="Add demo image URL" value={url} onChange={event => setUrl(event.target.value)} />
      <Button variant="outline" disabled={busy || !url.trim() || images.length >= 10}
        onClick={() => run(async () => {
          const link = url.trim();
          if (!/^https?:\/\//i.test(link)) throw new Error('Enter a valid image URL');
          const image = new Image();
          image.src = link;
          await image.decode();
          const result = append([link]);
          setUrl('');
          return result;
        }, 'Image added')}>Add</Button>
    </div>}
  </section>;
}
