import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';
const BUYER_ID = '00000000-0000-0000-0000-000000000001';
const TX_ID = '30000000-0000-0000-0000-000000000071';

describe('PR 071 – Financial Transaction Database & API (/api/finance/transactions)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects non-finance roles with 403', async () => {
    const app = createApp();
    const buyerToken = signAuthToken({ sub: BUYER_ID, email: 'buyer@estatehub.demo', role: 'BUYER' });

    const res = await request(app)
      .post('/api/finance/transactions')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ type: 'BOOKING_DEPOSIT', amountPaise: 500000, paymentMethod: 'UPI' });
    expect(res.status).toBe(403);
  });

  it('rejects non-integer paise amounts with 400', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    const res = await request(app)
      .post('/api/finance/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'BOOKING_DEPOSIT', amountPaise: 123.45, paymentMethod: 'UPI' });
    expect(res.status).toBe(400);
  });

  it('creates transaction with integer paise and INR conversion', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        financialTransaction: {
          create: vi.fn().mockResolvedValue({
            id: TX_ID,
            reference: 'TXN-20261231-ABCDEF',
            type: 'BOOKING_DEPOSIT',
            status: 'PENDING',
            amountPaise: 250050n,
            currency: 'INR',
            paymentMethod: 'UPI',
          }),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-71' }) },
      })) as never);

    const res = await request(app)
      .post('/api/finance/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'BOOKING_DEPOSIT', amountPaise: 250050, paymentMethod: 'UPI' });

    expect(res.status).toBe(201);
    expect(res.body.data.amountPaise).toBe(250050);
    expect(res.body.data.amountInr).toBe(2500.5);
  });
});
