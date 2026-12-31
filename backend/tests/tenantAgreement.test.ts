import { Prisma, RentalAgreementStatus } from '@prisma/client';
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
const AGR_ACTIVE_ID = '00000000-0000-0000-0000-000000000801';
const AGR_EXPIRED_ID = '00000000-0000-0000-0000-000000000802';

function buildMockAgreement(
  id: string,
  status: RentalAgreementStatus,
  startDate: Date,
  endDate: Date,
  hasBinaryPdf = true,
) {
  return {
    id,
    propertyId: PROP_ID,
    tenantId: TENANT_ID,
    ownerId: OWNER_ID,
    monthlyRent: new Prisma.Decimal(36000),
    securityDeposit: new Prisma.Decimal(108000),
    startDate,
    endDate,
    status,
    terms: '11-month residential lease with 1-month notice period and society rules.',
    documentUrl: null,
    documentName: hasBinaryPdf ? `lease-${id.slice(0, 6)}.pdf` : null,
    documentContent: hasBinaryPdf ? Buffer.from('%PDF-1.4\n%Authorized Lease\n%%EOF') : null,
    createdAt: new Date('2026-02-01T10:00:00.000Z'),
    updatedAt: new Date('2026-02-01T10:00:00.000Z'),
    property: {
      id: PROP_ID,
      title: '2 BHK Indiranagar Residence',
      addressLine: '100 Feet Road, Indiranagar',
      location: { city: 'Bengaluru', locality: 'Indiranagar' },
    },
    tenant: {
      id: TENANT_ID,
      email: 'tenant@estatehub.demo',
      phone: '+91 9810443478',
      profile: { fullName: 'Vikram Iyer' },
    },
    owner: {
      id: OWNER_ID,
      email: 'owner@estatehub.demo',
      phone: '+91 9900112233',
      profile: { fullName: 'Ramesh Owner' },
    },
  };
}

describe('PR 026 – Rental Agreement Access API (/api/tenant/agreements)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces authentication (401), role checks (403), and tenant ownership on all endpoints (403)', async () => {
    const app = createApp();

    expect((await request(app).get('/api/tenant/agreements')).status).toBe(401);
    expect((await request(app).get(`/api/tenant/agreements/${AGR_ACTIVE_ID}`)).status).toBe(401);
    expect((await request(app).get(`/api/tenant/agreements/${AGR_ACTIVE_ID}/download`)).status).toBe(401);

    const sellerToken = signAuthToken({
      sub: SELLER_ID,
      email: 'seller@estatehub.demo',
      role: 'SELLER',
    });
    expect(
      (
        await request(app)
          .get('/api/tenant/agreements')
          .set('Authorization', `Bearer ${sellerToken}`)
      ).status,
    ).toBe(403);

    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    // Cross-tenant access blocked on both details & download
    vi.spyOn(prisma.rentalAgreement, 'findUnique').mockResolvedValueOnce({
      tenantId: OTHER_TENANT_ID,
    } as never);
    expect(
      (
        await request(app)
          .get(`/api/tenant/agreements/${AGR_ACTIVE_ID}`)
          .set('Authorization', `Bearer ${tenantToken}`)
      ).status,
    ).toBe(403);

    vi.spyOn(prisma.rentalAgreement, 'findUnique').mockResolvedValueOnce({
      tenantId: OTHER_TENANT_ID,
    } as never);
    expect(
      (
        await request(app)
          .get(`/api/tenant/agreements/${AGR_ACTIVE_ID}/download`)
          .set('Authorization', `Bearer ${tenantToken}`)
      ).status,
    ).toBe(403);
  });

  it('lists active and expired rental agreements with remaining lease duration without fabricating records', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: TENANT_ID } as never);

    const futureEnd = new Date(Date.now() + 65 * 86_400_000);
    const pastEnd = new Date('2025-12-31T00:00:00.000Z');
    vi.spyOn(prisma.rentalAgreement, 'findMany').mockResolvedValueOnce([
      buildMockAgreement(
        AGR_ACTIVE_ID,
        RentalAgreementStatus.ACTIVE,
        new Date('2026-02-01T00:00:00.000Z'),
        futureEnd,
        true,
      ),
      buildMockAgreement(
        AGR_EXPIRED_ID,
        RentalAgreementStatus.EXPIRED,
        new Date('2025-01-01T00:00:00.000Z'),
        pastEnd,
        false,
      ),
    ] as never);

    const res = await request(app)
      .get('/api/tenant/agreements')
      .set('Authorization', `Bearer ${tenantToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.count).toBe(2);
    expect(res.body.data.items[0]).toMatchObject({
      id: AGR_ACTIVE_ID,
      status: 'ACTIVE',
      monthlyRent: 36000,
      securityDeposit: 108000,
      hasDocument: true,
    });
    expect(res.body.data.items[0].remainingDays).toBeGreaterThan(0);
    expect(res.body.data.items[1]).toMatchObject({
      id: AGR_EXPIRED_ID,
      status: 'EXPIRED',
      remainingDays: 0,
      remainingDurationLabel: 'Expired',
      hasDocument: false,
    });

    // Empty when tenant has no agreements (no fake agreements generated)
    vi.spyOn(prisma.rentalAgreement, 'findMany').mockResolvedValueOnce([] as never);
    const emptyRes = await request(app)
      .get('/api/tenant/agreements?status=ACTIVE')
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data.items).toEqual([]);
  });

  it('retrieves single agreement details and streams authorized PDFs while returning 404 if no PDF exists', async () => {
    const app = createApp();
    const tenantToken = signAuthToken({
      sub: TENANT_ID,
      email: 'tenant@estatehub.demo',
      role: 'TENANT',
    });

    const futureEnd = new Date(Date.now() + 90 * 86_400_000);
    const findUniqueSpy = vi.spyOn(prisma.rentalAgreement, 'findUnique');

    // GET /:id details
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce(
        buildMockAgreement(
          AGR_ACTIVE_ID,
          RentalAgreementStatus.ACTIVE,
          new Date('2026-02-01T00:00:00.000Z'),
          futureEnd,
          true,
        ) as never,
      );

    const detailRes = await request(app)
      .get(`/api/tenant/agreements/${AGR_ACTIVE_ID}`)
      .set('Authorization', `Bearer ${tenantToken}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data).toMatchObject({
      id: AGR_ACTIVE_ID,
      propertyTitle: '2 BHK Indiranagar Residence',
      ownerName: 'Ramesh Owner',
      monthlyRent: 36000,
      securityDeposit: 108000,
      hasDocument: true,
    });

    // GET /:id/download streams stored PDF bytes
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce({
        id: AGR_ACTIVE_ID,
        tenantId: TENANT_ID,
        documentName: 'signed-lease.pdf',
        documentUrl: null,
        documentContent: Buffer.from('%PDF-1.4\n%Authorized Lease\n%%EOF'),
      } as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValueOnce({ id: 'audit-dl-1' } as never);

    const dlRes = await request(app)
      .get(`/api/tenant/agreements/${AGR_ACTIVE_ID}/download`)
      .set('Authorization', `Bearer ${tenantToken}`);

    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-type']).toContain('application/pdf');
    expect(dlRes.headers['content-disposition']).toContain('signed-lease.pdf');
    expect(dlRes.body.toString('utf8')).toContain('%PDF-1.4');

    // GET /:id/download returns 404 when no PDF exists (does not fabricate fake legal agreement)
    findUniqueSpy
      .mockResolvedValueOnce({ tenantId: TENANT_ID } as never)
      .mockResolvedValueOnce({
        id: AGR_EXPIRED_ID,
        tenantId: TENANT_ID,
        documentName: null,
        documentUrl: null,
        documentContent: null,
      } as never);

    const missingPdfRes = await request(app)
      .get(`/api/tenant/agreements/${AGR_EXPIRED_ID}/download`)
      .set('Authorization', `Bearer ${tenantToken}`);
    expect(missingPdfRes.status).toBe(404);
  });
});
