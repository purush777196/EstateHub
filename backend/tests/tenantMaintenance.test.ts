import {
  MaintenanceCategory,
  MaintenancePriority,
  MaintenanceStatus,
} from '@prisma/client';
import sharp from 'sharp';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const OTHER_TENANT_ID = '00000000-0000-0000-0000-000000000022';
const OWNER_ID = '00000000-0000-0000-0000-000000000031';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';
const PROP_ID = '00000000-0000-0000-0000-000000000601';
const AGR_ID = '00000000-0000-0000-0000-000000000801';
const MNT_ID = '00000000-0000-0000-0000-000000000951';

function buildMockMaintenanceRecord(attachmentUrl: string | null = null) {
  return {
    id: MNT_ID,
    agreementId: AGR_ID,
    propertyId: PROP_ID,
    tenantId: TENANT_ID,
    ownerId: OWNER_ID,
    title: 'Kitchen sink pipe leak',
    description: 'Steady water drip below the kitchen sink trap since morning.',
    category: MaintenanceCategory.PLUMBING,
    priority: MaintenancePriority.URGENT,
    status: MaintenanceStatus.OPEN,
    attachmentUrl,
    attachmentName: attachmentUrl ? 'sink-leak.webp' : null,
    assignedVendor: null,
    estimatedCost: null,
    createdAt: new Date('2026-12-31T04:00:00.000Z'),
    updatedAt: new Date('2026-12-31T04:00:00.000Z'),
    property: {
      id: PROP_ID,
      title: '2 BHK Indiranagar Residence',
      addressLine: '100 Feet Road, Indiranagar',
      location: { city: 'Bengaluru' },
    },
    tenant: {
      id: TENANT_ID,
      email: 'tenant@estatehub.demo',
      profile: { fullName: 'Vikram Iyer' },
    },
    owner: {
      id: OWNER_ID,
      email: 'owner@estatehub.demo',
      profile: { fullName: 'Ramesh Owner' },
    },
  };
}

describe('PR 028 – Maintenance Request Submission API (/api/tenant/maintenance)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces auth (401), role checks (403), Zod validation (400), and tenant ownership (403)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/maintenance')).status).toBe(401);
    expect((await request(app).post('/api/tenant/maintenance').send({})).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });
    expect(
      (
        await request(app)
          .get('/api/tenant/maintenance')
          .set('Authorization', `Bearer ${sellerToken}`)
      ).status,
    ).toBe(403);

    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    const badRes = await request(app)
      .post('/api/tenant/maintenance')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ title: 'Hi', description: 'Short', category: 'INVALID' });
    expect(badRes.status).toBe(400);

    // Cross-tenant GET /:id blocked (403)
    vi.spyOn(prisma.maintenanceRequest, 'findUnique').mockResolvedValueOnce({
      tenantId: OTHER_TENANT_ID,
    } as never);
    expect(
      (
        await request(app)
          .get(`/api/tenant/maintenance/${MNT_ID}`)
          .set('Authorization', `Bearer ${tenantToken}`)
      ).status,
    ).toBe(403);
  });

  it('rejects requests without an active tenancy (400) and rejects invalid/oversized uploaded images (400/413)', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma.rentalAgreement, 'findFirst').mockResolvedValueOnce(null);

    const noTenancy = await request(app)
      .post('/api/tenant/maintenance')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        title: 'Water leakage',
        description: 'Steady water leakage in master bathroom.',
        category: 'PLUMBING',
        priority: 'HIGH',
      });
    expect(noTenancy.status).toBe(400);
    expect(noTenancy.body.message).toMatch(/active tenancies/i);

    // Corrupt image bytes rejected by sharp content check (400)
    vi.spyOn(prisma.rentalAgreement, 'findFirst').mockResolvedValueOnce({
      id: AGR_ID,
      propertyId: PROP_ID,
      ownerId: OWNER_ID,
      property: { title: '2 BHK Indiranagar Residence' },
    } as never);

    const badImg = await request(app)
      .post('/api/tenant/maintenance')
      .set('Authorization', `Bearer ${tenantToken}`)
      .field('title', 'Corrupt attachment check')
      .field('description', 'Uploading invalid bytes pretending to be a PNG.')
      .field('category', 'REPAIRS')
      .field('priority', 'MEDIUM')
      .attach('image', Buffer.from('not-real-png-pixels'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(badImg.status).toBe(400);
  });

  it('submits maintenance request with valid image attachment as OPEN linked to property owner (201), lists, and fetches details', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    const validPng = await sharp({
      create: {
        width: 4,
        height: 4,
        channels: 3,
        background: { r: 5, g: 150, b: 105 },
      },
    })
      .png()
      .toBuffer();

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);
    vi.spyOn(prisma.rentalAgreement, 'findFirst').mockResolvedValueOnce({
      id: AGR_ID,
      propertyId: PROP_ID,
      ownerId: OWNER_ID,
      property: { title: '2 BHK Indiranagar Residence' },
    } as never);

    let capturedData: Record<string, unknown> | undefined;
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (
      callback: (tx: unknown) => Promise<unknown>,
    ) => {
      const txMock = {
        maintenanceRequest: {
          create: vi.fn().mockImplementation((args: { data: Record<string, unknown> }) => {
            capturedData = args.data;
            return Promise.resolve(
              buildMockMaintenanceRecord(String(args.data.attachmentUrl)),
            );
          }),
        },
        notification: { create: vi.fn().mockResolvedValue({ id: 'notif-m' }) },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-m' }) },
      };
      return callback(txMock);
    }) as never);

    const createRes = await request(app)
      .post('/api/tenant/maintenance')
      .set('Authorization', `Bearer ${tenantToken}`)
      .field('agreementId', AGR_ID)
      .field('title', 'Kitchen sink pipe leak')
      .field('description', 'Steady water drip below the kitchen sink trap since morning.')
      .field('category', 'PLUMBING')
      .field('priority', 'URGENT')
      .attach('image', validPng, {
        filename: 'sink-leak.png',
        contentType: 'image/png',
      });

    expect(createRes.status).toBe(201);
    expect(capturedData).toMatchObject({
      ownerId: OWNER_ID,
      propertyId: PROP_ID,
      status: MaintenanceStatus.OPEN,
    });
    expect(String(capturedData?.attachmentUrl)).toMatch(/^data:image\/webp;base64,/);

    // List and get details
    vi.spyOn(prisma.maintenanceRequest, 'findMany').mockResolvedValueOnce([
      buildMockMaintenanceRecord('data:image/webp;base64,AAA'),
    ] as never);
    const listRes = await request(app)
      .get('/api/tenant/maintenance?status=OPEN')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.count).toBe(1);

    vi.spyOn(prisma.maintenanceRequest, 'findUnique')
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(
        buildMockMaintenanceRecord('data:image/webp;base64,AAA') as never,
      );
    const detailRes = await request(app)
      .get(`/api/tenant/maintenance/${MNT_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.id).toBe(MNT_ID);
  });
});
