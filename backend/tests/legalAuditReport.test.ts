import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';

describe('PR 090 – Legal Audit History & Reports (/api/legal/reports/*)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('redacts sensitive fields from audit events', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      {
        id: 'ev-1',
        actorRole: 'LEGAL_OFFICER',
        action: 'LEGAL_DOCUMENT_FILE_UPLOADED',
        entityType: 'LEGAL_DOCUMENT_FILE',
        entityId: 'doc-1',
        metadata: {
          originalName: 'deed.pdf',
          storedName: 'secret-uuid.pdf',
          contentSnapshot: 'private text',
          sha256: 'abc',
        },
        createdAt: new Date('2026-12-01T00:00:00Z'),
      },
    ] as never);
    vi.spyOn(prisma.auditLog, 'count').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/legal/reports/audit')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items[0].metadata.originalName).toBe('deed.pdf');
    expect(res.body.data.items[0].metadata).not.toHaveProperty('storedName');
    expect(res.body.data.items[0].metadata).not.toHaveProperty('contentSnapshot');
    expect(res.body.data.items[0].metadata).not.toHaveProperty('sha256');
  });

  it('exports safe CSV without sensitive columns', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      {
        id: 'ev-1',
        actorRole: 'LEGAL_OFFICER',
        action: 'LEGAL_DISPUTE_CREATED',
        entityType: 'LEGAL_DISPUTE',
        entityId: 'dsp-1',
        metadata: { description: 'confidential' },
        createdAt: new Date('2026-12-01T00:00:00Z'),
      },
    ] as never);
    vi.spyOn(prisma.auditLog, 'count').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/legal/reports/export')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.header['content-type']).toContain('text/csv');
    expect(res.text).not.toContain('confidential');
    expect(res.text).toContain('ev-1,LEGAL_DISPUTE_CREATED,LEGAL_DISPUTE,dsp-1');
  });
});
