import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BuyerProfileSection } from '@/features/buyer/components/BuyerProfileSection';
import { buyerProfileService } from '@/features/buyer/services/buyerProfileService';
import { useAuthStore } from '@/store/authStore';
import { usePreferenceStore } from '@/store/preferenceStore';

function renderProfile() {
  return render(
    <MemoryRouter>
      <BuyerProfileSection />
      <Toaster />
    </MemoryRouter>,
  );
}

describe('PR 001 – Buyer Profile & Preferences UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.getState().loginAsRole('BUYER', 'Aarav Reddy');
    usePreferenceStore.getState().setBuyerProfilePreferences({
      address: '14-2-45, Benz Circle, Vijayawada, AP',
      preferredPropertyType: 'APARTMENT',
      preferredLocation: 'Vijayawada',
      budgetMin: 4000000,
      budgetMax: 20000000,
      preferredBedrooms: 3,
      preferredFurnishing: 'SEMI_FURNISHED',
    });
  });

  it('displays profile details, validates invalid budgets, and supports Cancel', async () => {
    renderProfile();

    expect(await screen.findByText('Aarav Reddy')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Edit Profile & Preferences/i }));

    const maxInput = screen.getByLabelText(/Maximum Budget/i);
    fireEvent.change(maxInput, { target: { value: '1000000' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Preferences/i }));

    expect(
      await screen.findByText(/Maximum budget must be greater than or equal to minimum budget/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(await screen.findByRole('button', { name: /Edit Profile & Preferences/i })).toBeInTheDocument();
    expect(usePreferenceStore.getState().budgetMax).toBe(20000000);
  });

  it('saves updated buyer profile & preferences and persists across remount', async () => {
    const firstRender = renderProfile();

    expect(await screen.findByText('Aarav Reddy')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Edit Profile & Preferences/i }));

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Aarav Kumar' } });
    fireEvent.change(screen.getByLabelText(/Address/i), { target: { value: 'Road No 12, Jubilee Hills' } });
    fireEvent.change(screen.getByLabelText(/Maximum Budget/i), { target: { value: '25000000' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Preferences/i }));

    await waitFor(() => {
      expect(screen.getByText('Aarav Kumar')).toBeInTheDocument();
    });
    expect(usePreferenceStore.getState().budgetMax).toBe(25000000);

    firstRender.unmount();

    renderProfile();
    expect(await screen.findByText('Aarav Kumar')).toBeInTheDocument();
    expect(screen.getByText(/Road No 12, Jubilee Hills/i)).toBeInTheDocument();
  });

  it('surfaces backend authentication errors cleanly when real API mode fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, message: 'Authentication required' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const res = await buyerProfileService.getProfile(false);
    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(401);
    expect(res.error).toBe('Authentication required');
  });
});
