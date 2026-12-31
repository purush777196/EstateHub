import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const app = createApp();
const basePath = '/api/owner/properties';
const ownerId = '00000000-0000-0000-0000-000000000010';
const propertyId = '11111111-1111-4111-8111-111111111111';

const auth = (role: 'PROPERTY_OWNER' | 'SELLER' | 'BUYER' | 'TENANT', sub = ownerId) =>
  'Bearer ' + signAuthToken({ sub, email: 'owner@example.com', role });

const validInput = {
  title: 'Greenfield 2BHK Apartment',
  description: 'Spacious family apartment close to metro station.',
  category: 'APARTMENT',
  listingType: 'RENT',
  price: 35000,
  builtUpArea: 1400,
  bedrooms: 2,
  bathrooms: 2,
  addressLine: 'Plot 14, Jubilee Hills',
  city: 'Hyderabad',
  state: 'Telangana',
  pincode: '500033',
  furnishing: 'SEMI_FURNISHED',
  amenities: ['Parking', 'Power Backup'],
};

const mockRecord = {
  id: propertyId,
  ownerId,
  ...validInput,
  status: 'DRAFT',
  slug: 'greenfield-2bhk-apartment',
  location: { city: 'Hyderabad', state: 'Telangana', pincode: '500033', locality: 'Telangana 500033' },
  images: [],
  amenities: [],
};

afterEach(() => {
  vi.restoreAllMocks();
});

it('requires an authenticated property owner on all endpoints', async () => {
  await request(app).get(basePath).expect(401);
  await request(app).post(basePath).send(validInput).expect(401);
  await request(app).get(`${basePath}/${propertyId}`).expect(401);
  await request(app).put(`${basePath}/${propertyId}`).send(validInput).expect(401);
  await request(app).patch(`${basePath}/${propertyId}`).send({ price: 40000 }).expect(401);
  await request(app).delete(`${basePath}/${propertyId}`).expect(401);

  for (const role of ['BUYER', 'SELLER', 'TENANT'] as const) {
    await request(app).get(basePath).set('Authorization', auth(role)).expect(403);
    await request(app).post(basePath).set('Authorization', auth(role)).send(validInput).expect(403);
  }
});

it.each([
  { listingType: 'SALE' },
  { price: -1000 },
  { pincode: '00000' },
  { ownerId: 'other-owner' },
  { status: 'PUBLISHED' },
])('rejects invalid or protected fields %o', async patch => {
  const create = vi.spyOn(prisma.property, 'create');
  await request(app)
    .post(basePath)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ ...validInput, ...patch })
    .expect(400);
  expect(create).not.toHaveBeenCalled();
});

it('creates, lists, views, and updates properties scoped to the authenticated owner', async () => {
  const create = vi.spyOn(prisma.property, 'create').mockResolvedValue(mockRecord as never);
  const findMany = vi.spyOn(prisma.property, 'findMany').mockResolvedValue([mockRecord] as never);
  const findFirst = vi.spyOn(prisma.property, 'findFirst').mockResolvedValue(mockRecord as never);
  const update = vi.spyOn(prisma.property, 'update').mockResolvedValue({
    ...mockRecord,
    price: 38000,
  } as never);

  const created = await request(app)
    .post(basePath)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send(validInput)
    .expect(201);
  expect(created.body.data.id).toBe(propertyId);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({
      listingType: 'RENT',
      status: 'DRAFT',
      owner: { connect: { id: ownerId, role: 'PROPERTY_OWNER', status: 'ACTIVE', archivedAt: null } },
    }),
  }));

  await request(app).get(basePath).set('Authorization', auth('PROPERTY_OWNER')).expect(200);
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ ownerId, listingType: 'RENT' }),
  }));

  await request(app)
    .get(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);
  expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ id: propertyId, ownerId, listingType: 'RENT' }),
  }));

  const patched = await request(app)
    .patch(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .send({ price: 38000 })
    .expect(200);
  expect(patched.body.data.price).toBe(38000);
  expect(update).toHaveBeenCalled();
});

it('returns 404 when accessing another owner property', async () => {
  vi.spyOn(prisma.property, 'findFirst').mockResolvedValue(null);
  await request(app)
    .get(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(404);
});

it('prevents deleting a property with active leases or dependent records', async () => {
  vi.spyOn(prisma.property, 'findFirst').mockResolvedValue({
    id: propertyId,
    status: 'RENTED',
    _count: { rentalApps: 1, visits: 0, offers: 0, purchases: 0, enquiries: 0 },
  } as never);
  const del = vi.spyOn(prisma.property, 'delete');

  await request(app)
    .delete(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(409);
  expect(del).not.toHaveBeenCalled();
});

it('deletes a rental property when no active leases or dependent records exist', async () => {
  vi.spyOn(prisma.property, 'findFirst').mockResolvedValue({
    id: propertyId,
    status: 'DRAFT',
    _count: { rentalApps: 0, visits: 0, offers: 0, purchases: 0, enquiries: 0 },
  } as never);
  const del = vi.spyOn(prisma.property, 'delete').mockResolvedValue(mockRecord as never);

  const res = await request(app)
    .delete(`${basePath}/${propertyId}`)
    .set('Authorization', auth('PROPERTY_OWNER'))
    .expect(200);
  expect(res.body.data).toEqual({ id: propertyId, deleted: true });
  expect(del).toHaveBeenCalledWith({ where: { id: propertyId } });
});
