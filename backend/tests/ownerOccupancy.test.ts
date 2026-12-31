import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/occupancy';
const ownerId = '00000000-0000-0000-0000-000000000020';
const propertyId = '22222222-2222-4222-8222-222222222222';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT') =>
  'Bearer ' + signAuthToken({ sub: ownerId, email: 'owner@example.com', role });

const occupiedProperty = {
  id: propertyId,
  title: 'Emerald Crest 2BHK',
  status: 'RENTED',
  price: 36000,
  location: { city: 'Hyderabad' },
  _count: { rentalApps: 1 },
};

const vacantProperty = {
  id: propertyId,
  title: 'Sunrise Studio',
  status: 'PUBLISHED',
  price: 22000,
  location: { city: 'Pune' },
  _count: { rentalApps: 0 },
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('enforces PROPERTY_OWNER authentication on occupancy endpoints', async () => {
  await request(app).get(basePath).expect(401);
  await request(app).get(`${basePath}/${propertyId}`).expect(401);
  await request(app).patch(`${basePath}/${propertyId}`).send({ occupancyStatus: 'VACANT' }).expect(401);

  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
    await request(app).patch(`${basePath}/${propertyId}`).set('Authorization', auth(role))
      .send({ occupancyStatus: 'VACANT' }).expect(403);
  }
});

it('lists derived occupancy and portfolio summary for the owner', async () => {
  const findMany = vi.spyOn(prisma.property, 'findMany').mockResolvedValue([
    occupiedProperty,
    { ...vacantProperty, id: '33333333-3333-4333-8333-333333333333' },
  ] as never);

  const res = await request(app)
    .get(basePath)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);

  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ ownerId, listingType: 'RENT' }),
  }));
  expect(res.body.data.summary).toEqual({
    totalProperties: 2,
    occupiedCount: 1,
    vacantCount: 1,
    occupancyRate: 50,
  });
  expect(res.body.data.properties[0].occupancyStatus).toBe('OCCUPIED');
  expect(res.body.data.properties[0].derivedFromLease).toBe(true);
  expect(res.body.data.properties[1].occupancyStatus).toBe('VACANT');
});

it('rejects invalid occupancy payloads and unknown fields', async () => {
  await request(app)
    .patch(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ occupancyStatus: 'UNKNOWN' })
    .expect(400);

  await request(app)
    .patch(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ occupancyStatus: 'VACANT', ownerId: 'other' })
    .expect(400);
});

it('returns 404 when accessing another owner property', async () => {
  vi.spyOn(prisma.property, 'findFirst').mockResolvedValue(null);
  await request(app)
    .get(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(404);
});

it('prevents marking a property VACANT while an active approved lease exists', async () => {
  vi.spyOn(prisma.property, 'findFirst').mockResolvedValue(occupiedProperty as never);
  const update = vi.spyOn(prisma.property, 'update');

  await request(app)
    .patch(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ occupancyStatus: 'VACANT' })
    .expect(409);
  expect(update).not.toHaveBeenCalled();
});

it('prevents marking a property OCCUPIED without an active approved lease', async () => {
  vi.spyOn(prisma.property, 'findFirst').mockResolvedValue(vacantProperty as never);
  const update = vi.spyOn(prisma.property, 'update');

  await request(app)
    .patch(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ occupancyStatus: 'OCCUPIED' })
    .expect(409);
  expect(update).not.toHaveBeenCalled();
});

it('allows consistent occupancy updates', async () => {
  vi.spyOn(prisma.property, 'findFirst').mockResolvedValue({
    ...vacantProperty,
    _count: { rentalApps: 1 },
  } as never);
  const update = vi.spyOn(prisma.property, 'update').mockResolvedValue(occupiedProperty as never);

  const res = await request(app)
    .patch(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ occupancyStatus: 'OCCUPIED' })
    .expect(200);

  expect(update).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: propertyId },
    data: { status: 'RENTED' },
  }));
  expect(res.body.data.occupancyStatus).toBe('OCCUPIED');
});
