import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';

describe('PR 072 – Transaction Search & Filtering (/api/finance/transactions)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects limit > 50 and invalid date ranges (400)', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    expect(
      (await request(app).get('/api/finance/transactions?limit=100').set('Authorization', `Bearer ${token}`)).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .get('/api/finance/transactions?fromDate=2026-12-31&toDate=2026-01-01')
          .set('Authorization', `Bearer ${token}`)
      ).status,
    ).toBe(400);
  });

  it('returns filtered transactions with pagination', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findMany').mockResolvedValue([
      { id: 't1', reference: 'TXN-1', amountPaise: 100000n, status: 'SETTLED' },
    ] as never);
    vi.spyOn(prisma.financialTransaction, 'count').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/finance/transactions?status=SETTLED&paymentMethod=UPI&page=1&limit=10')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.items[0].amountInr).toBe(1000);
    expect(res.body.data.pagination.total).toBe(1);
  });
});
