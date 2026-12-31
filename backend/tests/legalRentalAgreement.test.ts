import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';
const PROP_ID = '10000000-0000-0000-0000-000000000085';
const TENANT_ID = '00000000-0000-0000-0000-000000000021';
const OWNER_ID = '00000000-0000-0000-0000-000000000002';

describe('PR 085 – Legal Rental Agreements (/api/legal/rental-agreements)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects endDate <= startDate with 400', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    const res = await request(app)
      .post('/api/legal/rental-agreements')
      .set('Authorization', `Bearer ${token}`)
      .send({
        propertyId: PROP_ID,
        tenantId: TENANT_ID,
        ownerId: OWNER_ID,
        monthlyRentPaise: 3000000,
        securityDepositPaise: 6000000,
        startDate: '2027-06-01',
        endDate: '2027-01-01',
        termsSummary: 'Standard 11 month lease terms.',
      });
    expect(res.status).toBe(400);
  });

  it('creates valid rental agreement draft', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({
      id: PROP_ID,
      ownerId: OWNER_ID,
      title: 'Indiranagar Loft',
    } as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ createdAt: new Date() } as never);

    const res = await request(app)
      .post('/api/legal/rental-agreements')
      .set('Authorization', `Bearer ${token}`)
      .send({
        propertyId: PROP_ID,
        tenantId: TENANT_ID,
        ownerId: OWNER_ID,
        monthlyRentPaise: 3000000,
        securityDepositPaise: 6000000,
        startDate: '2027-01-01',
        endDate: '2027-12-01',
        termsSummary: 'Standard 11 month lease terms.',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.monthlyRentInr).toBe(30000);
    expect(res.body.data.status).toBe('DRAFT');
  });
});
