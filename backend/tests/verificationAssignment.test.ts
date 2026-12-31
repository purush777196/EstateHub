import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const ADMIN_ID = '00000000-0000-0000-0000-000000000099';
const OFFICER_ID = '00000000-0000-0000-0000-000000000061';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const REQ_ID = '20000000-0000-0000-0000-000000000064';

describe('PR 064 – Officer Assignment & Priority (/api/verification/requests/:id/*)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks unauthorized roles with 403', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({ sub: BUYER_ID, email: 'buyer@estatehub.demo', role: 'BUYER' });

    const res = await request(app)
      .patch(`/api/verification/requests/${REQ_ID}/assign`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ officerId: OFFICER_ID });
    expect(res.status).toBe(403);
  });

  it('allows admin to assign an active officer and records audit history', async () => {
    const app = createApp();
    const adminToken = signAuthToken({ sub: ADMIN_ID, email: 'admin@estatehub.demo', role: 'SUPER_ADMIN' });
    const auditCreate = vi.fn().mockResolvedValue({ id: 'aud-64' });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      assignedOfficerId: null,
      priority: 'MEDIUM',
      status: 'PENDING',
    } as never);
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: OFFICER_ID,
      role: 'VERIFICATION_OFFICER',
      status: 'ACTIVE',
    } as never);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        verificationRequest: {
          update: vi.fn().mockResolvedValue({
            id: REQ_ID,
            assignedOfficerId: OFFICER_ID,
            priority: 'HIGH',
          }),
        },
        auditLog: { create: auditCreate },
      })) as never);

    const res = await request(app)
      .patch(`/api/verification/requests/${REQ_ID}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ officerId: OFFICER_ID, priority: 'HIGH', reason: 'Urgent deal' });

    expect(res.status).toBe(200);
    expect(res.body.data.assignedOfficerId).toBe(OFFICER_ID);
    expect(auditCreate).toHaveBeenCalledOnce();
  });

  it('rejects assigning a non-officer user (400)', async () => {
    const app = createApp();
    const adminToken = signAuthToken({ sub: ADMIN_ID, email: 'admin@estatehub.demo', role: 'SUPER_ADMIN' });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      assignedOfficerId: null,
      priority: 'MEDIUM',
      status: 'PENDING',
    } as never);
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: BUYER_ID,
      role: 'BUYER',
      status: 'ACTIVE',
    } as never);

    const res = await request(app)
      .patch(`/api/verification/requests/${REQ_ID}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ officerId: BUYER_ID });
    expect(res.status).toBe(400);
  });
});
