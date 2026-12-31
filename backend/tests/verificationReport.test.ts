import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const OFFICER_ID = '00000000-0000-0000-0000-000000000061';

describe('PR 070 – Verification Reports & Audit History (/api/verification/reports/*)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns scoped status and priority summary counts', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.verificationRequest, 'findMany').mockResolvedValue([
      { id: '1', status: 'APPROVED', priority: 'HIGH', submittedAt: new Date(), decidedAt: new Date() },
      { id: '2', status: 'PENDING', priority: 'HIGH', submittedAt: new Date(), decidedAt: null },
    ] as never);

    const res = await request(app)
      .get('/api/verification/reports/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.scope).toBe('ASSIGNED_OFFICER');
    expect(res.body.data.totalRequests).toBe(2);
    expect(res.body.data.byPriority.HIGH).toBe(2);
    expect(res.body.data.decidedCount).toBe(1);
  });

  it('returns paginated audit history', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([{ id: 'a1', action: 'VERIFICATION_DECISION_RECORDED' }] as never);
    vi.spyOn(prisma.auditLog, 'count').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/verification/reports/audit?page=1&limit=10')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.pagination.total).toBe(1);
  });
});
