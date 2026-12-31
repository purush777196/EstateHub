import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';
const DSP_ID = '40000000-0000-0000-0000-000000000088';

describe('PR 088 – Legal Dispute Management (/api/legal/disputes)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('requires resolutionSummary to resolve a dispute (400)', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    const res = await request(app)
      .patch(`/api/legal/disputes/${DSP_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'RESOLVED' });
    expect(res.status).toBe(400);
  });

  it('blocks invalid OPEN -> CLOSED transition (400)', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue({
      actorId: LEGAL_ID,
      createdAt: new Date(),
      metadata: { disputeId: DSP_ID, status: 'OPEN' },
    } as never);

    const res = await request(app)
      .patch(`/api/legal/disputes/${DSP_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'CLOSED', resolutionSummary: 'Attempted direct close from OPEN' });
    expect(res.status).toBe(400);
  });
});
