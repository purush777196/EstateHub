import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantMaintenance } from '@/features/tenant/components/TenantMaintenance';
import {
  tenantMaintenanceService,
  validateMaintenanceImageFile,
} from '@/features/tenant/services/tenantMaintenance.service';
import { useAuthStore } from '@/store/authStore';
import { usePropertyStore } from '@/store/propertyStore';
import type { MaintenanceRequest, RentalAgreement } from '@/types';

const ACTIVE_LEASE: RentalAgreement = {
  id: 'ragr-801',
  propertyId: 'prop-801',
  propertyTitle: 'Indiranagar Sovereign Villa',
  propertyAddress: '100 Feet Road, Indiranagar',
  tenantId: 'tenant-001',
  tenantName: 'Vikram Iyer',
  ownerId: 'owner-001',
  ownerName: 'Arjun Gupta',
  monthlyRent: 42000,
  securityDeposit: 126000,
  startDate: '2026-02-01',
  endDate: '2027-12-31',
  status: 'ACTIVE',
  terms: '11-month lease',
};

const INITIAL_REQUESTS: MaintenanceRequest[] = [
  {
    id: 'mnt-801',
    agreementId: 'ragr-801',
    propertyId: 'prop-801',
    propertyTitle: 'Indiranagar Sovereign Villa',
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-001',
    category: 'ELECTRICAL',
    priority: 'HIGH',
    title: 'Master bedroom MCB tripping',
    description: 'Circuit breaker trips whenever AC compressor starts.',
    status: 'IN_PROGRESS',
    assignedVendor: 'SparkFix Electricals',
    createdAt: '2026-12-20',
    updatedAt: '2026-12-21',
  },
  {
    id: 'mnt-802',
    agreementId: 'ragr-801',
    propertyId: 'prop-801',
    propertyTitle: 'Indiranagar Sovereign Villa',
    tenantId: 'tenant-001',
    tenantName: 'Vikram Iyer',
    ownerId: 'owner-001',
    category: 'CLEANING',
    priority: 'LOW',
    title: 'Overhead water tank cleaning',
    description: 'Scheduled periodic sanitization.',
    status: 'RESOLVED',
    assignedVendor: 'AquaClean Crew',
    createdAt: '2026-12-10',
    updatedAt: '2026-12-12',
  },
];

describe('PR 028 – Maintenance Request Submission', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('TENANT');
    usePropertyStore.setState({
      rentalAgreements: [ACTIVE_LEASE],
      maintenanceRequests: INITIAL_REQUESTS,
      properties: [
        ...usePropertyStore.getState().properties,
        {
          ...usePropertyStore.getState().properties[0],
          id: 'prop-801',
          title: 'Indiranagar Sovereign Villa',
          slug: 'indiranagar-sovereign-villa',
          intent: 'RENT',
          category: 'VILLA',
          listingStatus: 'PUBLISHED',
          price: 42000,
          ownerId: 'owner-001',
          ownerName: 'Arjun Gupta',
        },
      ],
    });
  });

  it('validates image file type and size limits accurately', () => {
    const invalidType = new File(['bad'], 'script.exe', { type: 'application/octet-stream' });
    expect(validateMaintenanceImageFile(invalidType)).toMatch(/JPG, PNG, or WebP/i);

    const validSmall = new File([new Uint8Array([1, 2, 3])], 'photo.png', {
      type: 'image/png',
    });
    expect(validateMaintenanceImageFile(validSmall)).toBeNull();
  });

  it('creates a new OPEN maintenance request via Create Maintenance Request form and supports search/status filters', async () => {
    render(
      <>
        <TenantMaintenance />
        <Toaster />
      </>,
    );

    expect(
      await screen.findByText('Maintenance Request History (2)'),
    ).toBeInTheDocument();

    // Filter by RESOLVED
    fireEvent.change(screen.getByLabelText(/Filter maintenance by status/i), {
      target: { value: 'RESOLVED' },
    });
    expect(screen.getByText('Maintenance Request History (1)')).toBeInTheDocument();
    expect(screen.getByText('Overhead water tank cleaning')).toBeInTheDocument();

    // Reset and search by vendor
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    fireEvent.change(screen.getByLabelText(/Search maintenance requests/i), {
      target: { value: 'SparkFix' },
    });
    expect(screen.getByText('Maintenance Request History (1)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));

    // Open Create Maintenance Request form
    fireEvent.click(
      screen.getByRole('button', { name: /Create Maintenance Request/i }),
    );

    fireEvent.change(screen.getByLabelText(/Maintenance Category/i), {
      target: { value: 'REPAIRS' },
    });
    fireEvent.change(screen.getByLabelText(/Maintenance Priority/i), {
      target: { value: 'URGENT' },
    });
    fireEvent.change(screen.getByLabelText(/Request Title/i), {
      target: { value: 'Balcony sliding door lock jammed' },
    });
    fireEvent.change(screen.getByLabelText(/Request Description/i), {
      target: {
        value: 'Sliding glass door latch on the main balcony will not lock properly.',
      },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Submit Maintenance Request/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Maintenance Request History (3)')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Balcony sliding door lock jammed'),
    ).toBeInTheDocument();
  });

  it('calls POST and GET /api/tenant/maintenance when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { ...INITIAL_REQUESTS[0], status: 'OPEN' },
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
      );

    await tenantMaintenanceService.createRequest(
      {
        agreementId: '00000000-0000-0000-0000-000000000801',
        title: 'Kitchen faucet leaking',
        description: 'Hot water tap washer needs replacement in kitchen.',
        category: 'PLUMBING',
        priority: 'HIGH',
      },
      false,
    );
    await tenantMaintenanceService.listRequests({ status: 'OPEN' }, false);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/maintenance'),
      expect.objectContaining({ method: 'POST' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/maintenance?status=OPEN'),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
