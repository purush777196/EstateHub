import { ENV_CONFIG, getAuthToken, type ApiResponse } from '@/services/apiClient';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { Property } from '@/types';
import type { GalleryImage } from './PropertyImageGallery';

export function demoGallery(id: string) {
  const user = useAuthStore.getState().currentUser;
  const item = usePropertyStore.getState().properties.find(p => p.id === id && p.ownerId === user?.id) as
    (Property & { gallery?: GalleryImage[] }) | undefined;
  if (user?.role !== 'SELLER' || !item || item.listingStatus === 'ARCHIVED') throw new Error('Property unavailable');
  return item.gallery ?? item.images.filter(url => url !== '/images/property-fallback.svg')
    .map((url, sortOrder) => ({ url, sortOrder, isCover: !sortOrder, id: id + '-' + sortOrder }));
}

export function saveDemoGallery(id: string, images: GalleryImage[]) {
  demoGallery(id);
  const gallery = images.map((item, sortOrder) => ({ ...item, sortOrder }));
  const urls = gallery.slice().sort((a, b) => Number(b.isCover) - Number(a.isCover)).map(item => item.url);
  const patch = { gallery, images: urls.length ? urls : ['/images/property-fallback.svg'] };
  const result = usePropertyStore.getState().updateProperty(id, patch);
  if (!result.ok) throw new Error(result.message);
  return gallery;
}

export function uploadImages(path: string, files: File[], progress: (value: number) => void) {
  return new Promise<GalleryImage[]>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', ENV_CONFIG.apiBaseUrl.replace(/\/$/, '') + path);
    const token = getAuthToken();
    if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.responseType = 'json';
    xhr.timeout = 120000;
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) progress(Math.round(event.loaded * 100 / event.total));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Upload interrupted. Check your connection.'));
    xhr.onload = () => {
      const result = xhr.response as ApiResponse<GalleryImage[]> | null;
      if (result?.success && result.data) resolve(result.data);
      else reject(new Error(result?.message || 'Image upload failed'));
    };
    const data = new FormData();
    files.forEach(file => data.append('images', file));
    xhr.send(data);
  });
}

export async function validateFile(file: File) {
  const type = file.name.split('.').pop()?.toLowerCase();
  if (!type || !['jpg', 'jpeg', 'png', 'webp'].includes(type) || file.type !== 'image/' + (type === 'jpg' ? 'jpeg' : type)) {
    throw new Error('Select JPG, PNG or WebP files');
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('Maximum 5 MB per image');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...bytes);
  const valid = type === 'webp' ? signature.startsWith('RIFF') && signature.endsWith('WEBP')
    : type === 'png' ? signature.startsWith('\x89PNG\r\n\x1a\n') : signature.startsWith('\xff\xd8\xff');
  if (!valid) throw new Error('Image contents do not match the file type');
  const bitmap = await createImageBitmap(file);
  const pixels = bitmap.width * bitmap.height;
  bitmap.close();
  if (pixels > 40000000) throw new Error('Maximum 40 megapixels per image');
}
