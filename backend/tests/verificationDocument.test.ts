import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const OWNER_ID = '00000000-0000-0000-0000-000000000010';
const OTHER_ID = '00000000-0000-0000-0000-000000000011';
const REQ_ID = '20000000-0000-0000-0000-000000000065';

describe('PR 065 – Private Ownership Document Upload (/api/verification/requests/:id/documents)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthorized access (403) to private documents', async () => {
    const app = createApp();
    const otherToken = signAuthToken({ sub: OTHER_ID, email: 'other@estatehub.demo', role: 'BUYER' });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      requesterId: OWNER_ID,
      assignedOfficerId: null,
    } as never);

    const res = await request(app)
      .get(`/api/verification/requests/${REQ_ID}/documents`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(res.status).toBe(403);
  });

  it('rejects unsupported file types with 400', async () => {
    const app = createApp();
    const ownerToken = signAuthToken({ sub: OWNER_ID, email: 'owner@estatehub.demo', role: 'SELLER' });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      requesterId: OWNER_ID,
      assignedOfficerId: null,
    } as never);

    const res = await request(app)
      .post(`/api/verification/requests/${REQ_ID}/documents`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('documentType', 'SALE_DEED')
      .attach('file', Buffer.from('not a pdf'), {
        filename: 'script.exe',
        contentType: 'application/x-msdownload',
      });
    expect(res.status).toBe(400);
  });
});
