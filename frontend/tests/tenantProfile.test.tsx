import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TenantProfile } from '@/features/tenant/components/TenantProfile';
import {
  calculateTenantProfileCompletion,
  tenantProfileService,
} from '@/features/tenant/services/tenantProfile.service';
import { useAuthStore } from '@/store/authStore';

describe('PR 021 – Tenant Profile Management', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('TENANT');
  });

  it('calculates completion percentage accurately across profile fields', () => {
    expect(
      calculateTenantProfileCompletion({
        fullName: 'Sneha Nair',
        phone: '+91 98490 55443',
        city: 'Bengaluru',
        address: 'HSR Layout Sector 1',
        occupation: 'Product Designer',
        employmentDetails: 'FinStack Technologies',
        preferredLocation: 'Indiranagar',
        budgetMin: 20000,
        budgetMax: 40000,
        preferredPropertyType: 'APARTMENT',
        preferredFurnishing: 'SEMI_FURNISHED',
        expectedMoveInDate: '2027-02-01',
      }),
    ).toBe(100);

    expect(
      calculateTenantProfileCompletion({
        fullName: 'Sneha Nair',
        phone: '+91 98490 55443',
        city: 'Bengaluru',
        address: 'HSR Layout Sector 1',
        occupation: '',
        employmentDetails: '',
        preferredLocation: '',
        budgetMin: 0,
        budgetMax: 0,
        preferredPropertyType: 'ALL',
        preferredFurnishing: 'ANY',
        expectedMoveInDate: '',
      }),
    ).toBe(50);
  });

  it('supports view, cancel, validation, save, toast notifications, and persistence across reload', async () => {
    const firstRender = render(
      <>
        <TenantProfile />
        <Toaster />
      </>,
    );

    expect(await screen.findByTestId('tenant-profile-completion')).toHaveTextContent('100% Complete');

    // Open edit mode and cancel discards changes
    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));
    const occupationInput = screen.getByLabelText(/Occupation/i);
    fireEvent.change(occupationInput, { target: { value: 'Temporary Title' } });
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    expect(screen.queryByText('Temporary Title')).not.toBeInTheDocument();

    // Edit, trigger validation on budgetMax < budgetMin, then fix and save
    fireEvent.click(screen.getByRole('button', { name: /Edit Profile/i }));

    fireEvent.change(screen.getByLabelText(/Min Monthly Budget/i), {
      target: { value: '60000' },
    });
    fireEvent.change(screen.getByLabelText(/Max Monthly Budget/i), {
      target: { value: '30000' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Maximum monthly budget must be greater than or equal to minimum budget/i,
    );

    fireEvent.change(screen.getByLabelText(/Occupation/i), {
      target: { value: 'Senior Architect' },
    });
    fireEvent.change(screen.getByLabelText(/Preferred Rental Location/i), {
      target: { value: 'Koramangala, Bengaluru' },
    });
    fireEvent.change(screen.getByLabelText(/Max Monthly Budget/i), {
      target: { value: '75000' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Profile/i }));

    await waitFor(() => {
      expect(screen.getByText('Senior Architect')).toBeInTheDocument();
      expect(screen.getByText('Koramangala, Bengaluru')).toBeInTheDocument();
    });

    // Simulate page refresh / re-mount and verify changes persist
    firstRender.unmount();

    render(
      <>
        <TenantProfile />
        <Toaster />
      </>,
    );

    expect(await screen.findByText('Senior Architect')).toBeInTheDocument();
    expect(screen.getByText('Koramangala, Bengaluru')).toBeInTheDocument();
  });

  it('calls GET and PUT /api/tenant/profile when mock mode is off', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              userId: 't-1',
              email: 'tenant@estatehub.demo',
              fullName: 'Sneha Nair',
              phone: '+91 98490 55443',
              city: 'Bengaluru',
              address: 'HSR Layout',
              occupation: 'Product Designer',
              employmentDetails: 'FinStack',
              preferredLocation: 'Indiranagar',
              budgetMin: 20000,
              budgetMax: 45000,
              preferredPropertyType: 'OFFICE',
              preferredFurnishing: 'SEMI_FURNISHED',
              expectedMoveInDate: '2027-02-01',
              completionPercent: 100,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              userId: 't-1',
              email: 'tenant@estatehub.demo',
              fullName: 'Sneha Nair',
              phone: '+91 98490 55443',
              city: 'Bengaluru',
              address: 'HSR Layout',
              occupation: 'Staff Designer',
              employmentDetails: 'FinStack',
              preferredLocation: 'Indiranagar',
              budgetMin: 25000,
              budgetMax: 50000,
              preferredPropertyType: 'OFFICE',
              preferredFurnishing: 'FURNISHED',
              expectedMoveInDate: '2027-03-01',
              completionPercent: 100,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const getRes = await tenantProfileService.getProfile(false);
    expect(getRes.success).toBe(true);
    expect(getRes.data?.preferredPropertyType).toBe('OFFICE_SPACE');

    const putRes = await tenantProfileService.updateProfile(
      {
        fullName: 'Sneha Nair',
        phone: '+91 98490 55443',
        city: 'Bengaluru',
        address: 'HSR Layout',
        occupation: 'Staff Designer',
        employmentDetails: 'FinStack',
        preferredLocation: 'Indiranagar',
        budgetMin: 25000,
        budgetMax: 50000,
        preferredPropertyType: 'OFFICE_SPACE',
        preferredFurnishing: 'FURNISHED',
        expectedMoveInDate: '2027-03-01',
      },
      false,
    );
    expect(putRes.success).toBe(true);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/tenant/profile'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/tenant/profile'),
      expect.objectContaining({ method: 'PUT' }),
    );
  });
});
