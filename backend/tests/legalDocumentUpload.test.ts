import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';
const DOC_ID = '40000000-0000-0000-0000-000000000082';

describe('PR 082 – Secure Legal Document Upload (/api/legal/documents/:id/upload)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unsupported file types with 400', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue({
      actorId: LEGAL_ID,
      createdAt: new Date(),
      metadata: { docId: DOC_ID, ownerId: LEGAL_ID, isPrivate: true },
    } as never);

    const res = await request(app)
      .post(`/api/legal/documents/${DOC_ID}/upload`)
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('bad'), {
        filename: 'payload.sh',
        contentType: 'application/x-sh',
      });
    expect(res.status).toBe(400);
  });
});
