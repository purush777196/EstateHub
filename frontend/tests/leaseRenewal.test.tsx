import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LeaseExpiryCard } from '@/features/tenant/components/LeaseExpiryCard';
import { LeaseRenewalForm } from '@/features/tenant/components/LeaseRenewalForm';
import { LeaseRenewalHistory } from '@/features/tenant/components/LeaseRenewalHistory';
import {
  calculateExpectedRenewalWindow,
  getLeaseExpiryCountdown,
  leaseRenewalService,
  type LeaseRenewalDto,
} from '@/features/tenant/services/leaseRenewal.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { RentalAgreement } from '@/types';

const FUTURE_END = new Date(Date.now() + 40 * 86_400_000)
  .toISOString()
  .slice(0, 10);

const ACTIVE_LEASE: RentalAgreement = {
  id: 'ragr-901',
  propertyId: 'prop-901',
  propertyTitle: 'Indiranagar Crest Apartment',
  propertyAddress: '100 Feet Road, Indiranagar',
  tenantId: 'tenant-001',
  tenantName: 'Vikram Iyer',
  ownerId: 'owner-001',
  ownerName: 'Arjun Gupta',
  monthlyRent: 38000,
  securityDeposit: 114000,
  startDate: '2026-02-01',
  endDate: FUTURE_END,
  status: 'ACTIVE',
  terms: '11-month standard lease',
};

const EXPIRED_LEASE: RentalAgreement = {
  ...ACTIVE_LEASE,
  id: 'ragr-902',
  propertyTitle: 'Expired Jubilee Flat',
  endDate: '2025-12-31',
  status: 'EXPIRED',
};

describe('PR 029 – Lease Renewal Request', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('TENANT');
    usePropertyStore.setState({
      rentalAgreements: [ACTIVE_LEASE, EXPIRED_LEASE],
    });
  });

  it('calculates renewal start/end dates and expiry countdown accurately', () => {
    const window = calculateExpectedRenewalWindow('2027-01-31', 12);
    expect(window.proposedStartDate).toBe('2027-02-01');
    expect(window.proposedEndDate).toBe('2028-01-31');

    const countdown = getLeaseExpiryCountdown(
      '2027-01-31',
      'ACTIVE',
      new Date('2027-01-01T00:00:00.000Z'),
    );
    expect(countdown.daysRemaining).toBe(30);
    expect(countdown.label).toBe('30 days remaining');
    expect(countdown.expired).toBe(false);
  });

  it('renders expiry countdown, Renew Lease button, renewal confirmation dialog, history, withdrawal, and preserves existing lease unchanged', async () => {
    const Harness = () => {
      const [renewals, setRenewals] = useState<LeaseRenewalDto[]>([]);
      const [openLease, setOpenLease] = useState<RentalAgreement | null>(null);

      return (
        <>
          <LeaseExpiryCard
            agreement={ACTIVE_LEASE}
            hasPendingRenewal={renewals.some(
              (r) => r.agreementId === ACTIVE_LEASE.id && r.status === 'PENDING',
            )}
            onRenewLease={(agr) => setOpenLease(agr)}
          />
          <LeaseExpiryCard
            agreement={EXPIRED_LEASE}
            onRenewLease={(agr) => setOpenLease(agr)}
          />
          {openLease && (
            <LeaseRenewalForm
              agreement={openLease}
              onSubmitted={(created) => {
                setRenewals((prev) => [created, ...prev]);
                setOpenLease(null);
              }}
              onCancel={() => setOpenLease(null)}
            />
          )}
          <LeaseRenewalHistory
            renewals={renewals}
            onWithdrawn={(updated) =>
              setRenewals((prev) =>
                prev.map((r) => (r.id === updated.id ? updated : r)),
              )
            }
          />
          <Toaster />
        </>
      );
    };

    render(<Harness />);

    expect(screen.getByText(/40 days remaining/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lease Expired/i })).toBeDisabled();

    // Open renewal form
    fireEvent.click(screen.getByRole('button', { name: /Renew Lease/i }));
    fireEvent.change(screen.getByLabelText(/Proposed Renewal Duration/i), {
      target: { value: '12' },
    });
    fireEvent.change(screen.getByLabelText(/Renewal Message to Owner/i), {
      target: { value: 'Happy to continue for another year.' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Submit Renewal Request/i }),
    );

    expect(
      await screen.findByRole('region', {
        name: /Lease renewal confirmation dialog/i,
      }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Confirm & Send Renewal Request/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Renewal Request History (1)')).toBeInTheDocument();
    });
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Renewal Pending/i })).toBeDisabled();

    // Existing lease remains completely unchanged until owner approval
    const untouchedLease = usePropertyStore
      .getState()
      .rentalAgreements.find((a) => a.id === ACTIVE_LEASE.id);
    expect(untouchedLease?.status).toBe('ACTIVE');
    expect(untouchedLease?.endDate).toBe(FUTURE_END);

    // Withdraw pending renewal request via confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /^Withdraw$/i }));
    expect(
      await screen.findByText(/Confirm Renewal Withdrawal/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Withdrawal/i }));

    await waitFor(() => {
      expect(screen.getByText('Withdrawn')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Renew Lease/i })).toBeEnabled();
  });

  it('prevents duplicate pending renewals (409) and calls backend lease-renewals API when mock mode is off', async () => {
    const first = await leaseRenewalService.submitRenewal(
      {
        agreementId: ACTIVE_LEASE.id,
        proposedDurationMonths: 11,
        proposedStartDate: FUTURE_END,
      },
      true,
    );
    expect(first.success).toBe(true);

    const dup = await leaseRenewalService.submitRenewal(
      {
        agreementId: ACTIVE_LEASE.id,
        proposedDurationMonths: 12,
        proposedStartDate: FUTURE_END,
      },
      true,
    );
    expect(dup.success).toBe(false);
    expect(dup.statusCode).toBe(409);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: 'api-ren-1', status: 'PENDING' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { items: [], count: 0 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { id: 'api-ren-1', status: 'WITHDRAWN' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await leaseRenewalService.submitRenewal(
      {
        agreementId: ACTIVE_LEASE.id,
        proposedDurationMonths: 11,
        proposedStartDate: FUTURE_END,
      },
      false,
    );
    await leaseRenewalService.listRenewals(false);
    await leaseRenewalService.withdrawRenewal('api-ren-1', false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/lease-renewals'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/lease-renewals'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/tenant/lease-renewals/api-ren-1/withdraw'),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
