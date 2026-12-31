import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';
const TX_ID = '30000000-0000-0000-0000-000000000073';

describe('PR 073 – Payment Gateway Sandbox Orders (/api/finance/payments/orders)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('creates sandbox order server-side without exposing secrets', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      reference: 'TXN-073',
      status: 'PENDING',
      amountPaise: 500000n,
      currency: 'INR',
      gatewayOrderId: null,
    } as never);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        financialTransaction: {
          update: vi.fn().mockResolvedValue({
            id: TX_ID,
            reference: 'TXN-073',
            amountPaise: 500000n,
            currency: 'INR',
          }),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-73' }) },
      })) as never);

    const res = await request(app)
      .post('/api/finance/payments/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ transactionId: TX_ID });

    expect(res.status).toBe(201);
    expect(res.body.data.sandbox).toBe(true);
    expect(res.body.data.orderId).toMatch(/^order_sbx_/);
    expect(res.body.data.amountPaise).toBe(500000);
    expect(res.body.data).not.toHaveProperty('secret');
  });

  it('rejects non-PENDING transactions with 400', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      status: 'SETTLED',
      amountPaise: 500000n,
    } as never);

    const res = await request(app)
      .post('/api/finance/payments/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ transactionId: TX_ID });
    expect(res.status).toBe(400);
  });
});
