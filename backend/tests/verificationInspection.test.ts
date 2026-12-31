import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const OFFICER_ID = '00000000-0000-0000-0000-000000000061';
const REQ_ID = '20000000-0000-0000-0000-000000000068';

describe('PR 068 – Property Inspection Scheduling (/api/verification/requests/:id/inspections)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects past dates with 400', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    const res = await request(app)
      .post(`/api/verification/requests/${REQ_ID}/inspections`)
      .set('Authorization', `Bearer ${token}`)
      .send({ scheduledDate: '2020-01-01', timeSlot: '09:00-11:00' });
    expect(res.status).toBe(400);
  });

  it('rejects conflicting officer time slots with 409', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.verificationRequest, 'findUnique').mockResolvedValue({
      id: REQ_ID,
      assignedOfficerId: OFFICER_ID,
      status: 'IN_REVIEW',
    } as never);
    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      {
        metadata: {
          verificationRequestId: 'other-req',
          officerId: OFFICER_ID,
          scheduledDate: '2027-06-15',
          timeSlot: '11:00-13:00',
        },
      },
    ] as never);

    const res = await request(app)
      .post(`/api/verification/requests/${REQ_ID}/inspections`)
      .set('Authorization', `Bearer ${token}`)
      .send({ scheduledDate: '2027-06-15', timeSlot: '11:00-13:00' });
    expect(res.status).toBe(409);
  });
});
