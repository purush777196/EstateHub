import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const OWNER_ID = '00000000-0000-0000-0000-000000000010';
const OTHER_ID = '00000000-0000-0000-0000-000000000011';
const OFFICER_ID = '00000000-0000-0000-0000-000000000061';
const PROP_ID = '10000000-0000-0000-0000-000000000062';
const REQ_ID = '20000000-0000-0000-0000-000000000062';

describe('PR 062 – Property Verification Request API (/api/verification/requests)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated creation with 401 and non-owner creation with 403', async () => {
    const app = createApp();
    expect((await request(app).post('/api/verification/requests').send({ propertyId: PROP_ID })).status).toBe(401);

    const otherToken = signAuthToken({ sub: OTHER_ID, email: 'other@estatehub.demo', role: 'SELLER' });
    vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({
      id: PROP_ID,
      ownerId: OWNER_ID,
      agentId: null,
      status: 'DRAFT',
      title: 'Test Villa',
    } as never);

    const res = await request(app)
      .post('/api/verification/requests')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ propertyId: PROP_ID });

    expect(res.status).toBe(403);
  });

  it('creates a verification request for an eligible property and rejects duplicates (409)', async () => {
    const app = createApp();
    const ownerToken = signAuthToken({ sub: OWNER_ID, email: 'owner@estatehub.demo', role: 'SELLER' });

    vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({
      id: PROP_ID,
      ownerId: OWNER_ID,
      agentId: null,
      status: 'PENDING_APPROVAL',
      title: 'Test Villa',
    } as never);

    vi.spyOn(prisma.verificationRequest, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (cb: (tx: unknown) => Promise<unknown>) => {
      return cb({
        verificationRequest: {
          create: vi.fn().mockResolvedValue({
            id: REQ_ID,
            propertyId: PROP_ID,
            requesterId: OWNER_ID,
            status: 'PENDING',
            priority: 'HIGH',
          }),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-1' }) },
      });
    }) as never);

    const created = await request(app)
      .post('/api/verification/requests')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ propertyId: PROP_ID, priority: 'HIGH', notes: 'Ready for review' });

    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('PENDING');

    vi.spyOn(prisma.verificationRequest, 'findFirst').mockResolvedValue({ id: REQ_ID } as never);
    const dup = await request(app)
      .post('/api/verification/requests')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ propertyId: PROP_ID });
    expect(dup.status).toBe(409);
  });

  it('enforces valid lifecycle transitions and role restrictions', async () => {
    const app = createApp();
    const officerToken = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      requesterId: OWNER_ID,
      status: 'PENDING',
    } as never);

    const invalid = await request(app)
      .patch(`/api/verification/requests/${REQ_ID}/status`)
      .set('Authorization', `Bearer ${officerToken}`)
      .send({ status: 'APPROVED' });
    expect(invalid.status).toBe(400);
  });
});
