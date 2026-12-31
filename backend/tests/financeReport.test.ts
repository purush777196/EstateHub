import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';

describe('PR 080 – Revenue Analytics & Financial Reports (/api/finance/reports/*)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('aggregates settled inflows, refunds, expenses, and net revenue accurately', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findMany').mockResolvedValue([
      { type: 'PURCHASE_PAYMENT', status: 'SETTLED', amountPaise: 1000000n, paymentMethod: 'UPI', reference: 'TXN-1', createdAt: new Date() },
      { type: 'BOOKING_DEPOSIT', status: 'REFUNDED', amountPaise: 200000n, paymentMethod: 'CARD', reference: 'TXN-2', createdAt: new Date() },
      { type: 'PLATFORM_EXPENSE', status: 'SETTLED', amountPaise: 150000n, paymentMethod: 'BANK_TRANSFER', reference: 'TXN-3', createdAt: new Date() },
    ] as never);

    const res = await request(app)
      .get('/api/finance/reports/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.settledInflowInr).toBe(10000);
    expect(res.body.data.refundsInr).toBe(2000);
    expect(res.body.data.expensesInr).toBe(1500);
    expect(res.body.data.netRevenueInr).toBe(6500);
  });

  it('exports CSV report with attachment headers', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findMany').mockResolvedValue([
      { type: 'PURCHASE_PAYMENT', status: 'SETTLED', amountPaise: 500000n, paymentMethod: 'UPI', reference: 'TXN-1', createdAt: new Date('2026-12-01T00:00:00Z') },
    ] as never);

    const res = await request(app)
      .get('/api/finance/reports/export')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.header['content-type']).toContain('text/csv');
    expect(res.text).toContain('TXN-1,PURCHASE_PAYMENT,SETTLED,UPI,500000,5000');
  });
});
