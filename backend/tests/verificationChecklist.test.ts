import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const OFFICER_ID = '00000000-0000-0000-0000-000000000061';
const REQ_ID = '20000000-0000-0000-0000-000000000066';

describe('PR 066 – Document Completeness Checklist (/api/verification/requests/:id/checklist)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('requires missingReason when item is MISSING (400)', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    const res = await request(app)
      .put(`/api/verification/requests/${REQ_ID}/checklist`)
      .set('Authorization', `Bearer ${token}`)
      .send({ items: [{ key: 'SALE_DEED', status: 'MISSING' }] });
    expect(res.status).toBe(400);
  });

  it('persists checklist and computes isComplete/missingCount', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({ id: REQ_ID } as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ createdAt: new Date() } as never);

    const res = await request(app)
      .put(`/api/verification/requests/${REQ_ID}/checklist`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [
          { key: 'SALE_DEED', status: 'VERIFIED' },
          { key: 'TAX_RECEIPT', status: 'MISSING', missingReason: 'Latest FY receipt not uploaded' },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.isComplete).toBe(false);
    expect(res.body.data.missingCount).toBe(1);
    expect(res.body.data.readyForDecision).toBe(true);
  });
});
