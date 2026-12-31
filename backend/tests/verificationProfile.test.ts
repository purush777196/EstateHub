import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const OFFICER_ID = '00000000-0000-0000-0000-000000000061';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';

describe('PR 061 – Verification Officer Profile API (/api/verification/profile)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated requests with 401 and non-officer roles with 403', async () => {
    const app = createApp();
    expect((await request(app).get('/api/verification/profile')).status).toBe(401);
    expect((await request(app).put('/api/verification/profile').send({})).status).toBe(401);

    const buyerToken = signAuthToken({
      sub: BUYER_ID,
      email: 'buyer@estatehub.demo',
      role: 'BUYER',
    });

    const forbidden = await request(app)
      .get('/api/verification/profile')
      .set('Authorization', `Bearer ${buyerToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('returns officer profile with metadata and completion percent on GET', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: OFFICER_ID,
      email: 'officer@estatehub.demo',
      phone: '+91 98765 43210',
      role: 'VERIFICATION_OFFICER',
      status: 'ACTIVE',
      profile: {
        fullName: 'Rohan Kulkarni',
        city: 'Pune',
        state: 'Maharashtra',
        address: 'FC Road, Shivajinagar',
        avatarUrl: null,
        bio: JSON.stringify({
          department: 'Field Verification',
          designation: 'Senior Verification Officer',
          employeeCode: 'VO-104',
          jurisdiction: 'Pune West',
        }),
      },
    } as never);

    const res = await request(app)
      .get('/api/verification/profile')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      userId: OFFICER_ID,
      role: 'VERIFICATION_OFFICER',
      fullName: 'Rohan Kulkarni',
      department: 'Field Verification',
      designation: 'Senior Verification Officer',
      employeeCode: 'VO-104',
      jurisdiction: 'Pune West',
      completionPercent: 100,
    });
  });

  it('rejects privilege escalation fields on PUT via strict validation (400)', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: OFFICER_ID } as never);

    const res = await request(app)
      .put('/api/verification/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Rohan Kulkarni',
        phone: '+91 98765 43210',
        city: 'Pune',
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
  });

  it('persists permitted profile fields and writes an audit log on PUT', async () => {
    const app = createApp();
    const token = signAuthToken({
      sub: OFFICER_ID,
      email: 'officer@estatehub.demo',
      role: 'VERIFICATION_OFFICER',
    });

    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: OFFICER_ID } as never);
    const auditCreate = vi.fn().mockResolvedValue({ id: 'aud-vo-1' });
    vi.spyOn(prisma, '$transaction').mockImplementation((async (callback: (tx: unknown) => Promise<unknown>) => {
      const txMock = {
        user: {
          update: vi.fn().mockResolvedValue({
            id: OFFICER_ID,
            email: 'officer@estatehub.demo',
            phone: '+91 98765 11111',
            role: 'VERIFICATION_OFFICER',
            status: 'ACTIVE',
          }),
        },
        userProfile: {
          upsert: vi.fn().mockResolvedValue({
            id: 'prof-vo-1',
            userId: OFFICER_ID,
            fullName: 'Rohan Kulkarni',
            city: 'Mumbai',
            state: 'Maharashtra',
            address: 'BKC, Bandra East',
            avatarUrl: null,
          }),
        },
        auditLog: { create: auditCreate },
      };
      return callback(txMock);
    }) as never);

    const res = await request(app)
      .put('/api/verification/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Rohan Kulkarni',
        phone: '+91 98765 11111',
        city: 'Mumbai',
        state: 'Maharashtra',
        address: 'BKC, Bandra East',
        department: 'Title Review',
        designation: 'Lead Officer',
        employeeCode: 'VO-104',
        jurisdiction: 'Mumbai MMR',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      role: 'VERIFICATION_OFFICER',
      city: 'Mumbai',
      department: 'Title Review',
      jurisdiction: 'Mumbai MMR',
      completionPercent: 100,
    });
    expect(auditCreate).toHaveBeenCalledOnce();
  });
});
