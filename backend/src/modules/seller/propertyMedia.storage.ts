import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ApiError } from '../../utils/apiError.js';

export const imageDirectory = resolve(process.env.PROPERTY_IMAGE_DIR || 'uploads/properties');
export const imagePath = '/uploads/properties';
export const maxBytes = 5 * 1024 * 1024;
export const maxImages = 10;
const origin = (process.env.MEDIA_PUBLIC_ORIGIN || 'http://localhost:' + env.PORT).replace(/\/$/, '');

export async function storeImage(file: Express.Multer.File) {
  if (file.size > maxBytes) throw new ApiError(413, 'Image exceeds 5 MB');
  let bytes: Buffer;
  try {
    const image = sharp(file.buffer, { failOn: 'warning', limitInputPixels: 40000000 });
    const { format, pages } = await image.metadata();
    const extension = file.originalname.split('.').pop()?.toLowerCase();
    if (!format || !['jpeg', 'png', 'webp'].includes(format) || file.mimetype !== 'image/' + format ||
        (extension === 'jpg' ? 'jpeg' : extension) !== format || (pages ?? 1) > 1) {
      throw new Error('Unsupported format');
    }
    // Decode all pixels, apply EXIF orientation and discard source metadata.
    bytes = await image.rotate().webp({ quality: 90 }).toBuffer();
  } catch {
    throw ApiError.badRequest('Select a valid, non-animated JPG, PNG or WebP image up to 40 megapixels');
  }
  const id = randomUUID();
  await mkdir(imageDirectory, { recursive: true });
  await writeFile(join(imageDirectory, id + '.webp'), bytes, { flag: 'wx' });
  return { id, url: origin + imagePath + '/' + id + '.webp' };
}

export async function discardImage(image: { id: string; url: string }) {
  if (!image.url.endsWith(imagePath + '/' + image.id + '.webp')) return;
  try {
    await unlink(join(imageDirectory, image.id + '.webp'));
  } catch (error) {
    logger.warn({ error, imageId: image.id }, 'Could not remove property image file');
  }
}
