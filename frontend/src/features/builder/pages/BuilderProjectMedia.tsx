import React, { useEffect, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { Button, Card, Input } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

interface ProjectMediaItem {
  id: string;
  url: string;
  caption: string;
  mimeType: string;
  sizeBytes: number;
}

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export const BuilderProjectMedia: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [media, setMedia] = useState<ProjectMediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<{ mimeType: string; sizeBytes: number } | null>(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadMedia = async () => {
    setLoading(true);
    try {
      const result = await backendApiClient.get<ProjectMediaItem[]>(`/builder/projects/${projectId}/media`);
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load project media');
      }
      setMedia(result.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load project media');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMedia();
  }, [projectId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Only JPEG, PNG, and WebP images are supported.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      toast.error('Image must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewUrl(String(reader.result));
      setFileMeta({ mimeType: file.type, sizeBytes: file.size });
    };
    reader.readAsDataURL(file);
  };

  const handleUpload = async () => {
    if (!previewUrl || !fileMeta) return;
    setUploading(true);
    try {
      const result = await backendApiClient.post<ProjectMediaItem>(
        `/builder/projects/${projectId}/media`,
        {
          url: previewUrl,
          caption: caption.trim(),
          mimeType: fileMeta.mimeType,
          sizeBytes: fileMeta.sizeBytes,
        },
      );
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Upload failed');
      }
      setMedia((prev) => [result.data!, ...prev]);
      setPreviewUrl(null);
      setFileMeta(null);
      setCaption('');
      toast.success('Project image uploaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (mediaId: string) => {
    try {
      const result = await backendApiClient.delete(`/builder/projects/${projectId}/media/${mediaId}`);
      if (!result.success) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Delete failed');
      }
      setMedia((prev) => prev.filter((item) => item.id !== mediaId));
      toast.success('Image deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Project Media Gallery" subtitle="Upload and manage JPEG, PNG, or WebP images (max 5 MB)." />

      <Card className="space-y-4">
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} />
        {previewUrl && (
          <div className="space-y-3">
            <img src={previewUrl} alt="Upload preview" className="max-h-48 rounded-lg object-cover" />
            <Input placeholder="Caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} />
            <Button variant="secondary" disabled={uploading} onClick={() => void handleUpload()}>
              <ImagePlus className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Upload Image'}
            </Button>
          </div>
        )}
      </Card>

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading project gallery…</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {media.map((item) => (
            <Card key={item.id} className="space-y-2 p-3">
              <img src={item.url} alt={item.caption || 'Project image'} className="h-40 w-full rounded-lg object-cover" />
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs text-slate-600">{item.caption || 'Untitled'}</span>
                <Button size="sm" variant="outline" onClick={() => void handleDelete(item.id)}>
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default BuilderProjectMedia;
