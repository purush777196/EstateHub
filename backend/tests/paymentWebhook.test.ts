import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { computeWebhookSignature } from '../src/modules/finance/paymentWebhook.service.js';

const SECRET = 'sandbox_webhook_secret_dev';
const TX_ID = '30000000-0000-0000-0000-000000000074';

describe('PR 074 – Payment Status & Webhook Handling (/api/finance/payments/webhook)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects invalid signature with 401', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/finance/payments/webhook')
      .set('x-payment-signature', 'bad_sig')
      .send({
        eventId: 'evt_001',
        orderId: 'order_sbx_1234',
        status: 'CAPTURED',
        amountPaise: 500000,
      });
    expect(res.status).toBe(401);
  });

  it('processes valid webhook once and ignores replay (idempotency)', async () => {
    const app = createApp();
    const payload = {
      eventId: 'evt_replay_01',
      orderId: 'order_sbx_1234',
      paymentId: 'pay_sbx_9999',
      status: 'CAPTURED',
      amountPaise: 500000,
    };
    const sig = computeWebhookSignature(JSON.stringify(payload), SECRET);

    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValueOnce(null);
    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      gatewayOrderId: 'order_sbx_1234',
      status: 'PENDING',
      amountPaise: 500000n,
    } as never);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({
        financialTransaction: {
          update: vi.fn().mockResolvedValue({
            id: TX_ID,
            status: 'CAPTURED',
            amountPaise: 500000n,
          }),
        },
        auditLog: { create: vi.fn().mockResolvedValue({ id: 'aud-74' }) },
      })) as never);

    const first = await request(app)
      .post('/api/finance/payments/webhook')
      .set('x-payment-signature', sig)
      .send(payload);
    expect(first.status).toBe(200);
    expect(first.body.data.duplicate).toBe(false);
    expect(first.body.data.credited).toBe(true);

    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValueOnce({ id: 'aud-74' } as never);
    const replay = await request(app)
      .post('/api/finance/payments/webhook')
      .set('x-payment-signature', sig)
      .send(payload);
    expect(replay.status).toBe(200);
    expect(replay.body.data.duplicate).toBe(true);
    expect(replay.body.data.credited).toBe(false);
  });

  it('rejects invalid state transition (FAILED -> CAPTURED) with 400', async () => {
    const app = createApp();
    const payload = {
      eventId: 'evt_bad_trans',
      orderId: 'order_sbx_fail',
      status: 'CAPTURED',
      amountPaise: 500000,
    };
    const sig = computeWebhookSignature(JSON.stringify(payload), SECRET);

    vi.spyOn(prisma.auditLog, 'findFirst').mockResolvedValue(null);
    vi.spyOn(prisma.financialTransaction, 'findUnique').mockResolvedValue({
      id: TX_ID,
      status: 'FAILED',
      amountPaise: 500000n,
    } as never);

    const res = await request(app)
      .post('/api/finance/payments/webhook')
      .set('x-payment-signature', sig)
      .send(payload);
    expect(res.status).toBe(400);
  });
});
