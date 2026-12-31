import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { signAuthToken } from '../src/utils/security.js';

const FINANCE_ID = '00000000-0000-0000-0000-000000000071';
const OTHER_ID = '00000000-0000-0000-0000-000000000011';
const TX_ID = '30000000-0000-0000-0000-000000000075';

describe('PR 075 – Invoice Generation & Download (/api/finance/invoices/:transactionId)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects invoice generation for PENDING transactions (400)', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      status: 'PENDING',
      amountPaise: 500000n,
    } as never);

    const res = await request(app)
      .post(`/api/finance/invoices/${TX_ID}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(400);
  });

  it('blocks unauthorized users with 403', async () => {
    const app = createApp();
    const otherToken = signAuthToken({ sub: OTHER_ID, email: 'other@estatehub.demo', role: 'BUYER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      payerId: '00000000-0000-0000-0000-000000000099',
      status: 'SETTLED',
      amountPaise: 500000n,
    } as never);

    const res = await request(app)
      .post(`/api/finance/invoices/${TX_ID}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(res.status).toBe(403);
  });

  it('generates unique invoice ref for SETTLED transaction', async () => {
    const app = createApp();
    const token = signAuthToken({ sub: FINANCE_ID, email: 'finance@estatehub.demo', role: 'FINANCE_MANAGER' });

    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      reference: 'TXN-075',
      type: 'BOOKING_DEPOSIT',
      status: 'SETTLED',
      currency: 'INR',
      amountPaise: 250000n,
      paymentMethod: 'UPI',
      payerId: null,
      propertyId: null,
      description: 'Booking deposit',
    } as never);
    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({ id: 'aud-75' } as never);

    const res = await request(app)
      .post(`/api/finance/invoices/${TX_ID}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(201);
    expect(res.body.data.invoiceRef).toMatch(/^INV-/);
    expect(res.body.data.amountInr).toBe(2500);
  });
});
