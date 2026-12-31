import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';
const OTHER_ID = '00000000-0000-0000-0000-000000000011';
const DOC_ID = '40000000-0000-0000-0000-000000000081';

describe('PR 081 – Legal Document Repository (/api/legal/documents)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks unauthorized users from reading another user legal document (403)', async () => {
    const app = createApp();
    const otherToken = signAuthToken({ sub: OTHER_ID, email: 'other@estatehub.demo', role: 'BUYER' });

    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue({
      actorId: LEGAL_ID,
      createdAt: new Date(),
      metadata: { docId: DOC_ID, ownerId: '00000000-0000-0000-0000-000000000099', isPrivate: true },
    } as never);

    const res = await request(app)
      .get(`/api/legal/documents/${DOC_ID}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(res.status).toBe(403);
  });

  it('catalogs a private legal document for legal officer', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.auditLog, 'create').mockImplementation((async (args: { data: { metadata: unknown } }) => ({
      createdAt: new Date(),
      metadata: args.data.metadata,
    })) as never);

    const res = await request(app)
      .post('/api/legal/documents')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Master Sale Deed Draft', category: 'SALE_AGREEMENT' });

    expect(res.status).toBe(201);
    expect(res.body.data.isPrivate).toBe(true);
  });
});
