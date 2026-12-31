import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const ADMIN_ID = '00000000-0000-0000-0000-000000000099';
const LEGAL_ID = '00000000-0000-0000-0000-000000000081';
const OTHER_LEGAL_ID = '00000000-0000-0000-0000-000000000082';
const ENTITY_ID = '40000000-0000-0000-0000-000000000086';

describe('PR 086 – Legal Review Queue & Assignment (/api/legal/reviews)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents non-admin officer from reassigning to someone else (403)', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    const res = await request(app)
      .patch(`/api/legal/reviews/${ENTITY_ID}/assign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reviewerId: OTHER_LEGAL_ID });
    expect(res.status).toBe(403);
  });

  it('allows admin to assign active legal officer', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: ADMIN_ID, email: 'admin@estatehub.demo', role: 'SUPER_ADMIN' });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: LEGAL_ID,
      role: 'LEGAL_OFFICER',
      status: 'ACTIVE',
    } as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ createdAt: new Date() } as never);

    const res = await request(app)
      .patch(`/api/legal/reviews/${ENTITY_ID}/assign`)
      .set('Authorization', `Bearer ${token}`)
      .send({ reviewerId: LEGAL_ID, note: 'Priority title review' });
    expect(res.status).toBe(200);
    expect(res.body.data.reviewerId).toBe(LEGAL_ID);
  });
});
