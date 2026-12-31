import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';
const PROP_ID = '10000000-0000-0000-0000-000000000087';

describe('PR 087 – Property Compliance Checklist (/api/legal/compliance/:propertyId)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('records evidence status and never asserts legal validity', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({ id: PROP_ID } as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ createdAt: new Date() } as never);

    const res = await request(app)
      .put(`/api/legal/compliance/${PROP_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [
          { requirement: 'OCCUPANCY_CERTIFICATE', reviewStatus: 'REVIEWED' },
          { requirement: 'SOCIETY_NOC', reviewStatus: 'MISSING' },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.missingCount).toBe(1);
    expect(res.body.data.assertsLegalValidity).toBe(false);
  });
});
