import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';
const TX_ID = '30000000-0000-0000-0000-000000000076';

describe('PR 076 – Refund Request & Approval (/api/finance/refunds)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects refund exceeding refundable balance (400)', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      reference: 'TXN-076',
      status: 'SETTLED',
      amountPaise: 100000n,
    } as never);
    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([
      { metadata: { transactionId: TX_ID, decision: 'APPROVED', amountPaise: 60000 } },
    ] as never);

    const res = await request(app)
      .post('/api/finance/refunds')
      .set('Authorization', `Bearer ${token}`)
      .send({ transactionId: TX_ID, amountPaise: 50000, reason: 'Partial cancellation' });

    expect(res.status).toBe(400);
  });

  it('creates valid partial refund request', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      reference: 'TXN-076',
      status: 'SETTLED',
      amountPaise: 100000n,
    } as never);
    vi.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ createdAt: new Date() } as never);

    const res = await request(app)
      .post('/api/finance/refunds')
      .set('Authorization', `Bearer ${token}`)
      .send({ transactionId: TX_ID, amountPaise: 40000, reason: 'Booking adjusted' });

    expect(res.status).toBe(201);
    expect(res.body.data.amountInr).toBe(400);
    expect(res.body.data.status).toBe('PENDING');
  });
});
