import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantAgreements } from '@/features/tenant/components/TenantAgreements';
import {
  calculateRemainingLeaseDuration,
  tenantAgreementService,
} from '@/features/tenant/services/tenantAgreement.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { RentalAgreement } from '@/types';

const FUTURE_END = new Date(Date.now() + 75 * 86_400_000).toISOString().slice(0, 10);

const SAMPLE_AGREEMENTS: RentalAgreement[] = [
  {
    id: 'ragr-501',
    propertyId: 'prop-501',
    propertyTitle: 'Indiranagar Sovereign Villa',
    propertyAddress: '100 Feet Road, Indiranagar, Bengaluru',
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-001',
    ownerName: 'Arjun Gupta',
    monthlyRent: 42000,
    securityDeposit: 126000,
    startDate: '2026-02-01',
    endDate: FUTURE_END,
    status: 'ACTIVE',
    terms: '11-month lease with 5% annual escalation and covered parking.',
    documentUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
    documentName: 'indiranagar-lease.pdf',
  },
  {
    id: 'ragr-502',
    propertyId: 'prop-502',
    propertyTitle: 'Banjara Greens Residency',
    propertyAddress: 'Road No. 12, Banjara Hills, Hyderabad',
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-002',
    ownerName: 'Meera Reddy',
    monthlyRent: 28000,
    securityDeposit: 84000,
    startDate: '2025-01-01',
    endDate: '2025-12-31',
    status: 'EXPIRED',
    terms: 'Expired 12-month standard residential lease.',
  },
];

describe('PR 026 – Rental Agreement Access', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('TENANT');
    usePropertyStore.setState({ rentalAgreements: SAMPLE_AGREEMENTS });
  });

  it('calculates remaining lease duration for active and expired agreements', () => {
    const expired = calculateRemainingLeaseDuration(
      '2025-01-01',
      '2025-12-31',
      'EXPIRED',
      new Date('2026-12-31T00:00:00.000Z'),
    );
    expect(expired.remainingDays).toBe(0);
    expect(expired.remainingDurationLabel).toBe('Expired');

    const active = calculateRemainingLeaseDuration(
      '2026-12-01',
      '2027-03-01',
      'ACTIVE',
      new Date('2026-12-31T00:00:00.000Z'),
    );
    expect(active.remainingDays).toBe(60);
    expect(active.remainingDurationLabel).toBe('2 months remaining');
  });

  it('lists active/expired agreements, supports search/status filters, details & preview modal, and handles PDF availability', async () => {
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    render(
      <>
        <TenantAgreements />
        <Toaster />
      </>,
    );

    expect(await screen.findByText('My Rental Agreements')).toBeInTheDocument();
    expect(screen.getByText('Indiranagar Sovereign Villa')).toBeInTheDocument();
    expect(screen.getByText('Banjara Greens Residency')).toBeInTheDocument();

    // Filter to EXPIRED agreements
    fireEvent.change(screen.getByLabelText(/Filter agreements by status/i), {
      target: { value: 'EXPIRED' },
    });
    expect(screen.getByText('Showing 1 of 2 agreements')).toBeInTheDocument();
    expect(screen.queryByText('Indiranagar Sovereign Villa')).not.toBeInTheDocument();

    // Reset & search by owner
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    fireEvent.change(screen.getByLabelText(/Search rental agreements/i), {
      target: { value: 'Arjun' },
    });
    expect(screen.getByText('Showing 1 of 2 agreements')).toBeInTheDocument();

    // Open Preview modal for active agreement
    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));
    expect(
      await screen.findByLabelText(/Rental agreement document preview/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Authorized PDF: indiranagar-lease.pdf/i)).toBeInTheDocument();

    // Authorized PDF download triggers browser anchor click + success toast
    const downloadBtns = screen.getAllByRole('button', { name: /Download PDF/i });
    fireEvent.click(downloadBtns[downloadBtns.length - 1]);

    await waitFor(() => {
      expect(clickSpy).toHaveBeenCalled();
    });
    expect(
      await screen.findByText(/Downloaded indiranagar-lease\.pdf\./i),
    ).toBeInTheDocument();

    // Unavailable PDF returns error notification rather than generating fake agreement
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    const listDownloadBtns = screen.getAllByRole('button', { name: /Download PDF/i });
    fireEvent.click(listDownloadBtns[1]);

    expect(
      await screen.findByText(/not uploaded for this lease yet/i),
    ).toBeInTheDocument();
  });

  it('calls GET /api/tenant/agreements, /:id, and /:id/download when mock mode is off', async () => {
    const createObjectUrlSpy = vi.fn().mockReturnValue('blob:agreement-pdf');
    const revokeObjectUrlSpy = vi.fn();
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: createObjectUrlSpy,
      revokeObjectURL: revokeObjectUrlSpy,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, data: { items: [], count: 0 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { ...SAMPLE_AGREEMENTS[0], hasDocument: true },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        }),
      );

    await tenantAgreementService.listAgreements({ status: 'ACTIVE' }, false);
    await tenantAgreementService.getAgreementDetails('ragr-501', false);
    const dl = await tenantAgreementService.downloadAgreementPdf('ragr-501', 'lease.pdf', false);

    expect(dl.success).toBe(true);
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/agreements?status=ACTIVE'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/agreements/ragr-501'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/tenant/agreements/ragr-501/download'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
