import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantApplications } from '@/features/tenant/components/TenantApplications';
import { applicationStatusService } from '@/features/tenant/services/applicationStatus.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { RentalApplication } from '@/types';

const SAMPLE_APPS: RentalApplication[] = [
  {
    id: 'rapp-101',
    propertyId: 'prop-101',
    propertyTitle: 'Indiranagar Garden Duplex',
    propertyCity: 'Bengaluru',
    monthlyRent: 45000,
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-001',
    ownerName: 'Arjun Gupta',
    moveInDate: '2027-02-01',
    leaseDurationMonths: 11,
    occupantsCount: 2,
    employmentInfo: 'Product Designer',
    status: 'SUBMITTED',
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  },
  {
    id: 'rapp-102',
    propertyId: 'prop-102',
    propertyTitle: 'Jubilee Hills Skyline Flat',
    propertyCity: 'Hyderabad',
    monthlyRent: 38000,
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-002',
    ownerName: 'Meera Reddy',
    moveInDate: '2027-02-15',
    leaseDurationMonths: 24,
    occupantsCount: 3,
    employmentInfo: 'Product Designer',
    status: 'UNDER_REVIEW',
    createdAt: '2026-12-18T11:00:00.000Z',
    updatedAt: '2026-12-21T14:30:00.000Z',
  },
  {
    id: 'rapp-103',
    propertyId: 'prop-103',
    propertyTitle: 'Kondapur Tech Corridor Studio',
    propertyCity: 'Hyderabad',
    monthlyRent: 24000,
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-003',
    ownerName: 'Karthik Rao',
    moveInDate: '2027-01-15',
    leaseDurationMonths: 11,
    occupantsCount: 1,
    employmentInfo: 'Product Designer',
    status: 'REJECTED',
    rejectionReason: 'Owner selected an applicant able to move in earlier.',
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-14T16:15:00.000Z',
  },
  {
    id: 'rapp-104',
    propertyId: 'prop-104',
    propertyTitle: 'Banjara Greens 3 BHK',
    propertyCity: 'Hyderabad',
    monthlyRent: 52000,
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-004',
    ownerName: 'Ananya Verma',
    moveInDate: '2027-03-01',
    leaseDurationMonths: 24,
    occupantsCount: 4,
    employmentInfo: 'Product Designer',
    status: 'APPROVED',
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-12T12:00:00.000Z',
  },
];

describe('PR 025 – Rental Application Status Tracking', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('TENANT');
    usePropertyStore.setState({ rentalApplications: SAMPLE_APPS });
  });

  it('lists applications with status badges, timestamps, rejection reason, search and status filter', async () => {
    render(
      <>
        <TenantApplications />
        <Toaster />
      </>,
    );

    expect(await screen.findByText('My Applications (4)')).toBeInTheDocument();
    expect(screen.getByText('Indiranagar Garden Duplex')).toBeInTheDocument();
    expect(screen.getByText('Kondapur Tech Corridor Studio')).toBeInTheDocument();
    expect(
      screen.getByText(/Rejection reason: Owner selected an applicant able to move in earlier./i),
    ).toBeInTheDocument();

    // Only SUBMITTED and UNDER_REVIEW rows expose Withdraw button
    expect(screen.getAllByRole('button', { name: /^Withdraw$/i })).toHaveLength(2);

    // Filter by status = REJECTED
    fireEvent.change(screen.getByLabelText(/Filter by application status/i), {
      target: { value: 'REJECTED' },
    });
    expect(screen.getByText('My Applications (1)')).toBeInTheDocument();
    expect(screen.queryByText('Indiranagar Garden Duplex')).not.toBeInTheDocument();

    // Search by keyword after reset
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    fireEvent.change(screen.getByLabelText(/Search applications/i), {
      target: { value: 'Jubilee' },
    });
    expect(screen.getByText('My Applications (1)')).toBeInTheDocument();
    expect(screen.getByText('Jubilee Hills Skyline Flat')).toBeInTheDocument();
  });

  it('opens application details modal with progress timeline and withdraws eligible pending application via confirmation dialog', async () => {
    render(
      <>
        <TenantApplications />
        <Toaster />
      </>,
    );

    await screen.findByText('My Applications (4)');

    // Open details for UNDER_REVIEW application (2nd card)
    const viewButtons = screen.getAllByRole('button', { name: /View Details/i });
    fireEvent.click(viewButtons[1]);

    expect(
      await screen.findByRole('list', { name: /Application progress timeline/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Moved to Under Review')).toBeInTheDocument();

    // Withdraw from details modal -> confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: /Withdraw Application/i }));
    expect(
      await screen.findByText(/Confirm Application Withdrawal/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Withdrawal Reason/i), {
      target: { value: 'Finalized another unit.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Withdrawal/i }));

    await waitFor(() => {
      const updated = usePropertyStore
        .getState()
        .rentalApplications.find((a) => a.id === 'rapp-102');
      expect(updated?.status).toBe('WITHDRAWN');
    });

    // Preserved in list as Withdrawn; only 1 pending Withdraw button remains
    expect(screen.getByText('My Applications (4)')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Withdraw$/i })).toHaveLength(1);
    expect(
      await screen.findByText(/has been withdrawn\./i),
    ).toBeInTheDocument();
  });

  it('prevents invalid withdrawal transitions and calls GET /:id and PATCH /:id/withdraw in API mode', async () => {
    const invalidRes = await applicationStatusService.withdrawApplication(
      'rapp-104',
      undefined,
      true,
    );
    expect(invalidRes.success).toBe(false);
    expect(invalidRes.statusCode).toBe(400);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { ...SAMPLE_APPS[0], canWithdraw: true, timeline: [] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { ...SAMPLE_APPS[0], status: 'WITHDRAWN', canWithdraw: false, timeline: [] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    await applicationStatusService.getApplicationDetails('rapp-101', false);
    await applicationStatusService.withdrawApplication('rapp-101', 'Changed plans', false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/applications/rapp-101'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/applications/rapp-101/withdraw'),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });
});
