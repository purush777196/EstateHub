import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';

describe('PR 089 – Agreement Expiry & Renewal Reminders (/api/legal/expiry-reminders)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('issues reminders once and skips duplicates on replay', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    const endDate = new Date(Date.now() + 5 * 86_400_000);
    vi.spyOn(prisma.rentalAgreement, 'findMany').mockResolvedValue([
      {
        id: 'ag-1',
        propertyId: 'p-1',
        tenantId: 't-1',
        ownerId: 'o-1',
        endDate,
        status: 'ACTIVE',
      },
    ] as never);
    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValueOnce(null);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ id: 'rem-1' } as never);

    const first = await request(app)
      .post('/api/legal/expiry-reminders/issue?daysAhead=30')
      .set('Authorization', `Bearer ${token}`);
    expect(first.status).toBe(200);
    expect(first.body.data.issuedCount).toBe(1);
    expect(first.body.data.skippedDuplicatesCount).toBe(0);

    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValueOnce({ id: 'rem-1' } as never);
    const replay = await request(app)
      .post('/api/legal/expiry-reminders/issue?daysAhead=30')
      .set('Authorization', `Bearer ${token}`);
    expect(replay.status).toBe(200);
    expect(replay.body.data.issuedCount).toBe(0);
    expect(replay.body.data.skippedDuplicatesCount).toBe(1);
  });
});
