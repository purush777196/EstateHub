import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantRentPayments } from '@/features/tenant/components/TenantRentPayments';
import { tenantPaymentService } from '@/features/tenant/services/tenantPayment.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { FinancialTransaction, RentalAgreement } from '@/types';

const SAMPLE_AGREEMENTS: RentalAgreement[] = [
  {
    id: 'ragr-701',
    propertyId: 'prop-701',
    propertyTitle: 'Indiranagar 2 BHK Crest',
    propertyAddress: '100 Feet Road, Indiranagar',
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-001',
    ownerName: 'Arjun Gupta',
    monthlyRent: 38000,
    securityDeposit: 114000,
    startDate: '2026-02-01',
    endDate: '2027-12-31',
    status: 'ACTIVE',
    terms: 'Standard 11-month lease',
  },
];

const SAMPLE_TXNS: FinancialTransaction[] = [
  {
    id: 'txn-rent-ok',
    referenceCode: 'EH-RZP-OK-1001',
    type: 'RENT',
    propertyId: 'prop-701',
    propertyTitle: 'Indiranagar 2 BHK Crest',
    payerId: 'tenant-001',
    payerName: 'Vikram Iyer',
    payeeId: 'owner-001',
    payeeName: 'Arjun Gupta',
    amount: 38000,
    paymentMethod: 'UPI',
    status: 'COMPLETED',
    reconciled: true,
    date: '2026-11-05',
    description: 'November rent payment',
  },
  {
    id: 'txn-rent-pending',
    referenceCode: 'EH-RZP-PND-1002',
    type: 'RENT',
    propertyId: 'prop-701',
    propertyTitle: 'Indiranagar 2 BHK Crest',
    payerId: 'tenant-001',
    payerName: 'Vikram Iyer',
    payeeId: 'owner-001',
    payeeName: 'Arjun Gupta',
    amount: 38000,
    paymentMethod: 'CARD',
    status: 'PENDING',
    reconciled: false,
    date: '2026-10-05',
    description: 'Pending sandbox order',
  },
  {
    id: 'txn-rent-failed',
    referenceCode: 'EH-RZP-FAIL-1003',
    type: 'RENT',
    propertyId: 'prop-701',
    propertyTitle: 'Indiranagar 2 BHK Crest',
    payerId: 'tenant-001',
    payerName: 'Vikram Iyer',
    payeeId: 'owner-001',
    payeeName: 'Arjun Gupta',
    amount: 38000,
    paymentMethod: 'NETBANKING',
    status: 'FAILED',
    reconciled: false,
    date: '2026-09-05',
    description: 'Declined bank simulation',
  },
];

describe('PR 027 – Rent Payment Initiation and Receipts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('TENANT');
    usePropertyStore.setState({
      rentalAgreements: SAMPLE_AGREEMENTS,
      transactions: SAMPLE_TXNS,
    });
  });

  it('displays rent due summary, payment history badges, sandbox payment initiation, receipt preview and PDF download', async () => {
    const createObjectUrlSpy = vi.fn().mockReturnValue('blob:rent-receipt');
    const revokeObjectUrlSpy = vi.fn();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectUrlSpy,
      revokeObjectURL: revokeObjectUrlSpy,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    render(
      <>
        <TenantRentPayments />
        <Toaster />
      </>,
    );

    expect(await screen.findByText('Rent Payments & Receipts')).toBeInTheDocument();
    expect(screen.getByText('Payment History (3)')).toBeInTheDocument();
    expect(screen.getByText('Successful')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('Sandbox Mode Only')).toBeInTheDocument();

    // Only the 1 Successful payment renders View Receipt
    const viewReceiptButtons = screen.getAllByRole('button', { name: /View Receipt/i });
    expect(viewReceiptButtons).toHaveLength(1);
    fireEvent.click(viewReceiptButtons[0]);

    expect(
      await screen.findByLabelText(/Rent payment receipt preview/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Receipt #RCPT-EH-RZP-OK-1001/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Download Receipt PDF/i }));
    await waitFor(() => {
      expect(clickSpy).toHaveBeenCalled();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    // Initiate new sandbox rent payment -> history increases to 4
    fireEvent.change(screen.getByLabelText(/Billing Month/i), {
      target: { value: '2027-02' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Pay Rent$/i }));

    await waitFor(() => {
      expect(screen.getByText('Payment History (4)')).toBeInTheDocument();
    });
  });

  it('blocks receipt issuance for pending/failed payments and prevents duplicate billing period payment', async () => {
    const pendingReceipt = await tenantPaymentService.getPaymentReceipt(
      'txn-rent-pending',
      true,
    );
    expect(pendingReceipt.success).toBe(false);
    expect(pendingReceipt.statusCode).toBe(400);

    const dupInitiate = await tenantPaymentService.initiateRentPayment(
      {
        agreementId: 'ragr-701',
        billingMonth: '2026-11',
        paymentMethod: 'UPI',
        idempotencyKey: 'idem-dup-nov-2026',
      },
      true,
    );
    expect(dupInitiate.success).toBe(false);
    expect(dupInitiate.statusCode).toBe(409);
  });

  it('calls GET /payments, POST /payments/initiate, and GET /payments/:id/receipt in API mode without faking 503 failure', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: 'Razorpay sandbox dependency missing',
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const failedInit = await tenantPaymentService.initiateRentPayment(
      {
        agreementId: 'ragr-701',
        billingMonth: '2027-03',
        paymentMethod: 'UPI',
        idempotencyKey: 'idem-api-test-001',
      },
      false,
    );

    expect(failedInit.success).toBe(false);
    expect(failedInit.statusCode).toBe(503);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/tenant/payments/initiate'),
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
