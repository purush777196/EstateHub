import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';
const DOC_ID = '40000000-0000-0000-0000-000000000083';

describe('PR 083 – Document Version History (/api/legal/documents/:id/versions)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('appends immutable revision with incrementing version number and SHA-256', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue({
      actorId: LEGAL_ID,
      createdAt: new Date(),
      metadata: { docId: DOC_ID, ownerId: LEGAL_ID },
    } as never);
    vi.spyOn(prisma.auditLog, 'count').mockResolvedValue(2);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ id: 'ver-3', createdAt: new Date() } as never);

    const res = await request(app)
      .post(`/api/legal/documents/${DOC_ID}/versions`)
      .set('Authorization', `Bearer ${token}`)
      .send({ changeSummary: 'Updated clause 4 indemnity', contentSnapshot: 'Agreement v3 body' });

    expect(res.status).toBe(201);
    expect(res.body.data.versionNumber).toBe(3);
    expect(res.body.data.immutable).toBe(true);
    expect(res.body.data.sha256).toHaveLength(64);
  });

  it('protects older revisions from modification or deletion (403)', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    expect(
      (await request(app).delete(`/api/legal/documents/${DOC_ID}/versions/v1`).set('Authorization', `Bearer ${token}`)).status,
    ).toBe(403);
    expect(
      (await request(app).patch(`/api/legal/documents/${DOC_ID}/versions/v1`).set('Authorization', `Bearer ${token}`).send({})).status,
    ).toBe(403);
  });
});
