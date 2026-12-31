import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const LEGAL_ID = '00000000-0000-0000-0000-000000000081';
const PROP_ID = '10000000-0000-0000-0000-000000000084';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const SELLER_ID = '00000000-0000-0000-0000-000000000002';

describe('PR 084 – Property Sale Agreements (/api/legal/sale-agreements)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects mismatched sellerId with 400', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({
      id: PROP_ID,
      ownerId: '00000000-0000-0000-0000-000000000099',
      title: 'Villa',
    } as never);

    const res = await request(app)
      .post('/api/legal/sale-agreements')
      .set('Authorization', `Bearer ${token}`)
      .send({
        propertyId: PROP_ID,
        buyerId: BUYER_ID,
        sellerId: SELLER_ID,
        agreedAmountPaise: 500000000,
        termsSummary: 'Standard sale agreement terms draft.',
      });
    expect(res.status).toBe(400);
  });

  it('creates draft sale agreement linked to authorized property/owner', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: LEGAL_ID, email: 'legal@estatehub.demo', role: 'LEGAL_OFFICER' });

    vi.spyOn(prisma.property, 'findUnique').mockResolvedValue({
      id: PROP_ID,
      ownerId: SELLER_ID,
      title: 'Skyline Villa',
    } as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ createdAt: new Date() } as never);

    const res = await request(app)
      .post('/api/legal/sale-agreements')
      .set('Authorization', `Bearer ${token}`)
      .send({
        propertyId: PROP_ID,
        buyerId: BUYER_ID,
        sellerId: SELLER_ID,
        agreedAmountPaise: 500000000,
        termsSummary: 'Standard sale agreement terms draft.',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('DRAFT');
    expect(res.body.data.agreedAmountInr).toBe(5000000);
  });
});
