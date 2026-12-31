import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantMoveManagement } from '@/features/tenant/components/TenantMoveManagement';
import { tenantMoveService } from '@/features/tenant/services/tenantMove.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { RentalAgreement } from '@/types';

const FUTURE_END = new Date(Date.now() + 90 * 86_400_000)
  .toISOString()
  .slice(0, 10);
const FUTURE_MOVE_OUT = new Date(Date.now() + 20 * 86_400_000)
  .toISOString()
  .slice(0, 10);

const ACTIVE_LEASE: RentalAgreement = {
  id: 'ragr-1001',
  propertyId: 'prop-1001',
  propertyTitle: 'Indiranagar Emerald Loft',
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
  terms: '11-month residential lease',
};

describe('PR 030 – Move-in and Move-out Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('TENANT');
    usePropertyStore.setState({
      rentalAgreements: [ACTIVE_LEASE],
      refunds: [],
    });
  });

  it('submits move-in checklist with key handover & meter readings, submits move-out pending owner confirmation, and updates history & timeline', async () => {
    render(
      <>
        <TenantMoveManagement />
        <Toaster />
      </>,
    );

    expect(
      await screen.findByText('Move-In & Move-Out Management'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Refund: HELD IN ESCROW/i)).toBeInTheDocument();

    // Key handover required validation
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm Move-In & Save Readings/i }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /confirm key handover/i,
    );

    // Check key handover, fill meter readings, submit move-in
    fireEvent.click(screen.getByLabelText(/Key Handover Confirmation/i));
    fireEvent.change(screen.getByLabelText(/Electricity Meter Reading/i), {
      target: { value: '1580.5' },
    });
    fireEvent.change(screen.getByLabelText(/Water Meter Reading/i), {
      target: { value: '420' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm Move-In & Save Readings/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Move-In & Move-Out History \(1\)/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('1580.5 kWh')).toBeInTheDocument();
    expect(screen.getByText('420 kL')).toBeInTheDocument();

    // Submit move-out request -> enters INSPECTION_PENDING (pending owner confirmation)
    fireEvent.change(screen.getByLabelText(/Preferred Move-Out Date/i), {
      target: { value: FUTURE_MOVE_OUT },
    });
    fireEvent.change(screen.getByLabelText(/Move-Out Reason/i), {
      target: { value: 'Relocating near new office campus.' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Submit Move-Out Request/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Move-In & Move-Out History \(2\)/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Active Move-Out Request')).toBeInTheDocument();
    expect(screen.getByText(/Pending Owner Confirmation/i)).toBeInTheDocument();
    expect(screen.getByText(/Refund: PENDING SETTLEMENT/i)).toBeInTheDocument();
    expect(
      screen.getByRole('list', { name: /Move management timeline/i }),
    ).toBeInTheDocument();
  });

  it('prevents duplicate active move-out requests (409) and calls backend endpoints when mock mode is off', async () => {
    const first = await tenantMoveService.submitMoveOut(
      {
        agreementId: ACTIVE_LEASE.id,
        preferredMoveOutDate: FUTURE_MOVE_OUT,
        reason: 'Relocating to Pune.',
      },
      true,
    );
    expect(first.success).toBe(true);

    const dup = await tenantMoveService.submitMoveOut(
      {
        agreementId: ACTIVE_LEASE.id,
        preferredMoveOutDate: FUTURE_MOVE_OUT,
        reason: 'Duplicate submission.',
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
            data: { leases: [], moveInRecord: null, activeMoveOutRequest: null, refundSummary: null, activities: [] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, data: { id: 'mov-api-1' } }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, data: { items: [], count: 0, activities: [] } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await tenantMoveService.getMoveManagement(false);
    await tenantMoveService.submitMoveOut(
      {
        agreementId: ACTIVE_LEASE.id,
        preferredMoveOutDate: FUTURE_MOVE_OUT,
        reason: 'Relocating to Pune.',
      },
      false,
    );
    await tenantMoveService.getMoveHistory(false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/move-management'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/move-out'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/tenant/move-history'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
