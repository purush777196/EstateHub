import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const OFFICER_ID = '00000000-0000-0000-0000-000000000061';
const REQ_ID = '20000000-0000-0000-0000-000000000067';
const PROP_ID = '10000000-0000-0000-0000-000000000067';

describe('PR 067 – RERA Information Management (/api/verification/requests/:id/rera)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('records declared RERA info as unverified and never asserts official verification', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      propertyId: PROP_ID,
    } as never);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        property: { update: vi.fn().mockResolvedValue({ id: PROP_ID }) },
        auditLog: { create: vi.fn().mockResolvedValue({ createdAt: new Date() }) },
      })) as never);

    const res = await request(app)
      .put(`/api/verification/requests/${REQ_ID}/rera`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        reraNumber: 'P52100012345',
        stateAuthority: 'MahaRERA',
        source: 'OWNER_DECLARATION',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.isUnverifiedClaim).toBe(true);
    expect(res.body.data.officialRegistryVerified).toBe(false);
  });
});
