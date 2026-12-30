import { randomUUID } from 'node:crypto';
import { readdir, rmdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const directory = await vi.hoisted(async () => {
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'estatehub-media-'));
  vi.stubEnv('PROPERTY_IMAGE_DIR', dir);
  return dir;
});

const app = createApp();
const id = randomUUID();
const sub = randomUUID();
const path = '/api/seller/properties/' + id + '/images';
const auth = (role: 'SELLER' | 'BUYER') =>
  'Bearer ' + signAuthToken({ sub, email: 'seller@example.com', role });
const token = auth('SELLER');
const upload = () => request(app).post(path).set('Authorization', token);
const patch = (action: string) => request(app).patch(path + '/' + action).set('Authorization', token);
const photo = () => sharp({ create: { width: 10, height: 8, channels: 3, background: 'blue' } });
const images = [0, 1].map(sortOrder => ({
  id: randomUUID(), sortOrder, isCover: !sortOrder, url: 'https://example.com/image.jpg',
}));

function gallery(rows: typeof images | null = []) {
  vi.spyOn(prisma.property, 'findFirst').mockResolvedValue((rows ? { id } : null) as never);
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id }]),
    property: { findFirst: vi.fn().mockResolvedValue(rows ? { images: [...rows] } : null) },
    propertyImage: {
      createMany: vi.fn(), findMany: vi.fn().mockResolvedValue(rows), update: vi.fn(), delete: vi.fn(),
    },
  };
  vi.spyOn(prisma, '$transaction').mockImplementation(async callback => callback(tx as never));
  return tx;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const name of await readdir(directory)) await unlink(join(directory, name));
});
afterAll(async () => { await rmdir(directory); vi.unstubAllEnvs(); });

it('requires an authenticated seller and checks ownership before parsing', async () => {
  gallery(null);
  await request(app).post(path).expect(401);
  await request(app).post(path).set('Authorization', auth('BUYER')).expect(403);
  await upload().expect(404);
  expect(prisma.property.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ id, ownerId: sub, archivedAt: null }),
  }));
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it('stores decoded JPG, PNG and WebP together, in order with one cover', async () => {
  const tx = gallery();
  await upload().attach('images', await photo().jpeg().toBuffer(), 'a.jpg')
    .attach('images', await photo().png().toBuffer(), 'b.png')
    .attach('images', await photo().webp().toBuffer(), 'c.webp').expect(201);
  const rows = tx.propertyImage.createMany.mock.calls[0][0].data;
  expect(rows).toMatchObject([{ propertyId: id, sortOrder: 0, isCover: true },
    { sortOrder: 1, isCover: false }, { sortOrder: 2, isCover: false }]);
  const response = await request(app).get(new URL(rows[0].url).pathname).expect(200);
  expect((await sharp(response.body).metadata()).format).toBe('webp');
  tx.property.findFirst.mockResolvedValue({ images: rows });
  await request(app).delete(path + '/' + rows[0].id).set('Authorization', token).expect(200);
  await request(app).get(new URL(rows[0].url).pathname).expect(404);
  expect(await readdir(directory)).toHaveLength(2);
});

it('rejects corrupt content and removes earlier staged files', async () => {
  gallery();
  await upload().attach('images', await photo().png().toBuffer(), 'one.png')
    .attach('images', Buffer.from([255, 216, 255, 0]), 'fake.jpg').expect(400);
  expect(await readdir(directory)).toEqual([]);
});

it('rejects mismatched and unsupported types', async () => {
  gallery();
  await upload().attach('images', await photo().png().toBuffer(), 'wrong.jpg').expect(400);
  await upload().attach('images', await photo().gif().toBuffer(), 'bad.gif').expect(400);
});

it('rejects files larger than 5 MB', async () => {
  gallery();
  await upload().attach('images', Buffer.alloc(5242881), 'large.png').expect(413);
});

it('counts existing images under lock and rolls back staged files', async () => {
  const tx = gallery(Array(10).fill(images[0]));
  await upload().attach('images', await photo().png().toBuffer(), 'new.png').expect(409);
  expect(tx.$queryRaw).toHaveBeenCalledOnce();
  expect(tx.propertyImage.createMany).not.toHaveBeenCalled();
  expect(await readdir(directory)).toEqual([]);
});

it('changes cover without changing positions', async () => {
  const tx = gallery(images);
  await patch('cover').send({ imageId: images[1].id }).expect(200);
  expect(tx.propertyImage.update.mock.calls.map(([arg]) => arg.data)).toEqual([
    { sortOrder: 0, isCover: false }, { sortOrder: 1, isCover: true },
  ]);
});

it('requires an exact permutation and keeps the cover when moving it', async () => {
  const tx = gallery(images);
  await patch('reorder').send({ imageIds: [images[0].id, images[0].id] }).expect(400);
  await patch('reorder').send({ imageIds: [images[1].id, randomUUID()] }).expect(400);
  expect(tx.propertyImage.update).not.toHaveBeenCalled();
  await patch('reorder').send({ imageIds: [images[1].id, images[0].id] }).expect(200);
  expect(tx.propertyImage.update.mock.calls[1][0].data).toEqual({ sortOrder: 1, isCover: true });
});

it('rejects foreign images and promotes the next cover on removal', async () => {
  const tx = gallery(images);
  await request(app).delete(path + '/' + randomUUID()).set('Authorization', token).expect(404);
  expect(tx.propertyImage.delete).not.toHaveBeenCalled();
  await request(app).delete(path + '/' + images[0].id).set('Authorization', token).expect(200);
  expect(tx.propertyImage.update.mock.calls[0][0].data).toEqual({ sortOrder: 0, isCover: true });
});

it('checks active seller ownership inside every write', async () => {
  const tx = gallery(null);
  await patch('cover').send({ imageId: images[0].id }).expect(404);
  await patch('reorder').send({ imageIds: [images[0].id] }).expect(404);
  await request(app).delete(path + '/' + images[0].id).set('Authorization', token).expect(404);
  for (const [args] of tx.property.findFirst.mock.calls) {
    expect(args.where).toMatchObject({ id, ownerId: sub, owner: { role: 'SELLER', status: 'ACTIVE' }, archivedAt: null });
  }
});
