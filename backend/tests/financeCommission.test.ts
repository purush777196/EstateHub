import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';
import { computeCommissionPaise } from '../src/modules/finance/financeCommission.service.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';
const AGENT_ID = '00000000-0000-0000-0000-000000000005';
const TX_ID = '30000000-0000-0000-0000-000000000077';

describe('PR 077 – Agent Commission Calculation (/api/finance/commissions)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rounds basis-point commission accurately in integer paise', () => {
    expect(computeCommissionPaise(1000000, 200)).toBe(20000); // 2% of ₹10,000 = ₹200
    expect(computeCommissionPaise(333, 150)).toBe(5); // 1.5% rounded
  });

  it('calculates commission for settled deal', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      reference: 'TXN-077',
      type: 'PURCHASE_PAYMENT',
      status: 'SETTLED',
      amountPaise: 50000000n, // ₹5,00,000
    } as never);
    vi.spyOn(prisma.auditLog, 'create').mockImplementation((async (args: { data: { metadata: unknown } }) => ({
      id: 'comm-1',
      metadata: args.data.metadata,
      createdAt: new Date(),
    })) as never);

    const res = await request(app)
      .post('/api/finance/commissions/calculate')
      .set('Authorization', `Bearer ${token}`)
      .send({ transactionId: TX_ID, agentId: AGENT_ID });

    expect(res.status).toBe(201);
    expect(res.body.data.rateBps).toBe(200);
    expect(res.body.data.commissionInr).toBe(10000);
  });
});
