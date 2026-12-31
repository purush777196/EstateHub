import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const OFFICER_ID = '00000000-0000-0000-0000-000000000061';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';

describe('PR 063 – Verification Queue Search & Filtering (/api/verification/queue)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated (401) and unauthorized roles (403)', async () => {
    const app = createApp();
    expect((await request(app).get('/api/verification/queue')).status).toBe(401);

    const buyerToken = signAuthToken({ sub: BUYER_ID, email: 'buyer@estatehub.demo', role: 'BUYER' });
    expect(
      (await request(app).get('/api/verification/queue').set('Authorization', `Bearer ${buyerToken}`)).status,
    ).toBe(403);
  });

  it('returns filtered queue with pagination metadata', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.verificationRequest, 'findMany').mockResolvedValue([
      { id: 'req-1', status: 'PENDING', priority: 'HIGH' },
    ] as never);
    vi.spyOn(prisma.verificationRequest, 'count').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/verification/queue?status=PENDING&priority=HIGH&fromDate=2026-01-01&toDate=2026-12-31&page=1&limit=10')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });

  it('rejects invalid date range (400)', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    const res = await request(app)
      .get('/api/verification/queue?fromDate=2026-12-31&toDate=2026-01-01')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
  });
});
