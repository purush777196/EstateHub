import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';

describe('PR 079 – Financial Reconciliation (/api/finance/reconciliation/run)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('matches gateway records and flags discrepancies without altering originals', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    const updateSpy = vi.spyOn(prisma.financialTransaction, 'update');
    vi.spyOn(prisma.financialTransaction, 'findMany').mockResolvedValue([
      { id: 'tx-1', gatewayOrderId: 'order_ok', amountPaise: 50000n, status: 'SETTLED' },
      { id: 'tx-2', gatewayOrderId: 'order_mismatch', amountPaise: 50000n, status: 'SETTLED' },
    ] as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ id: 'run-1', createdAt: new Date() } as never);

    const res = await request(app)
      .post('/api/finance/reconciliation/run')
      .set('Authorization', `Bearer ${token}`)
      .send({
        label: 'Dec 2026 Run',
        gatewayRecords: [
          { gatewayOrderId: 'order_ok', amountPaise: 50000, status: 'SETTLED' },
          { gatewayOrderId: 'order_mismatch', amountPaise: 49000, status: 'SETTLED' },
          { gatewayOrderId: 'order_missing', amountPaise: 10000, status: 'CAPTURED' },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.matchedCount).toBe(1);
    expect(res.body.data.discrepancyCount).toBe(2);
    expect(res.body.data.originalsAltered).toBe(false);
    expect(updateSpy).not.toHaveBeenCalled();
  });
});
