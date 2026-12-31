import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';

describe('PR 078 – Platform Expense Management (/api/finance/expenses)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects negative/non-integer expense amounts (400)', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    const res = await request(app)
      .post('/api/finance/expenses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        category: 'HOSTING',
        amountPaise: -100,
        vendor: 'CloudCo',
        description: 'Monthly server',
        incurredDate: '2026-12-01',
      });
    expect(res.status).toBe(400);
  });

  it('records categorized expense with audit history', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });
    const auditCreate = vi.fn().mockResolvedValue({ id: 'aud-78' });

    vi.spyOn(prisma, '$transaction').mockImplementation((async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        financialTransaction: {
          create: vi.fn().mockResolvedValue({
            id: 'exp-1',
            reference: 'TXN-EXP-1',
            type: 'PLATFORM_EXPENSE',
            status: 'SETTLED',
            amountPaise: 150000n,
            metadata: { category: 'HOSTING', vendor: 'CloudCo' },
          }),
        },
        auditLog: { create: auditCreate },
      })) as never);

    const res = await request(app)
      .post('/api/finance/expenses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        category: 'HOSTING',
        amountPaise: 150000,
        vendor: 'CloudCo',
        description: 'Monthly server',
        incurredDate: '2026-12-01',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.amountInr).toBe(1500);
    expect(auditCreate).toHaveBeenCalledOnce();
  });
});
