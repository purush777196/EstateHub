import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';
import { verificationChecklistService } from '../src/modules/verification/verificationChecklist.service.js';

const OFFICER_ID = '00000000-0000-0000-0000-000000000061';
const REQ_ID = '20000000-0000-0000-0000-000000000069';
const PROP_ID = '10000000-0000-0000-0000-000000000069';

describe('PR 069 – Verification Approval & Rejection (/api/verification/requests/:id/decision)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks approval when checklist is incomplete (400)', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      propertyId: PROP_ID,
      assignedOfficerId: OFFICER_ID,
      status: 'IN_REVIEW',
    } as never);
    vi.spyOn(verificationChecklistService, 'assertChecklistReady').mockResolvedValue({
      readyForDecision: true,
      isComplete: false,
      missingCount: 1,
    } as never);

    const res = await request(app)
      .post(`/api/verification/requests/${REQ_ID}/decision`)
      .set('Authorization', `Bearer ${token}`)
      .send({ decision: 'APPROVED', reason: 'All documents reviewed carefully' });
    expect(res.status).toBe(400);
  });

  it('records approval with officialTitleVerified=false disclaimer', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      propertyId: PROP_ID,
      assignedOfficerId: OFFICER_ID,
      status: 'IN_REVIEW',
    } as never);
    vi.spyOn(verificationChecklistService, 'assertChecklistReady').mockResolvedValue({
      readyForDecision: true,
      isComplete: true,
      missingCount: 0,
    } as never);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        verificationRequest: { update: vi.fn().mockResolvedValue({ status: 'APPROVED' }) },
        property: { update: vi.fn().mockResolvedValue({ id: PROP_ID }) },
        auditLog: { create: vi.fn().mockResolvedValue({ createdAt: new Date() }) },
      })) as never);

    const res = await request(app)
      .post(`/api/verification/requests/${REQ_ID}/decision`)
      .set('Authorization', `Bearer ${token}`)
      .send({ decision: 'APPROVED', reason: 'Submitted documents match internal checklist' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('APPROVED');
    expect(res.body.data.officialTitleVerified).toBe(false);
  });
});
